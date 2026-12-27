import { createHash, randomBytes } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import { POSTGRES_IMAGE, type Database } from '../domain/databases.ts';
import { Failure } from '../domain/failure.ts';
import { childMessage, classifyChildError } from '../domain/messages.ts';
import { ChildError, docker, dockerInput } from './docker.ts';

const LABEL = 'msrp.backup.folder';
const PLACE_LABEL = 'msrp.backup.place';
/** A copied folder keeps its ID, and its lock does not cover the original. Its place differs. */
const labelsOf = ({ id, path }: Folder): string[] => [
  `${LABEL}=${id}`,
  `${PLACE_LABEL}=${createHash('sha256').update(path).digest('hex').slice(0, 32)}`,
];
const READY_MS = 60_000;
/** For the server itself, beside the data. */
const SERVER_MB = 256;

/** Speed instead of safety: the data lives only as long as this container. */
const SERVER = [
  ...['fsync=off', 'full_page_writes=off', 'wal_level=minimal', 'max_wal_senders=0'],
  ...['max_wal_size=96MB', 'min_wal_size=32MB', 'shared_buffers=64MB', 'autovacuum=off'],
  ...['maintenance_work_mem=64MB', 'max_parallel_maintenance_workers=0', 'log_min_messages=panic'],
].flatMap((setting) => ['-c', setting]);

/** Of the backups: its ID and its real path. */
interface Folder {
  readonly id: string;
  readonly path: string;
}

/** A PostgreSQL server that nobody can reach and whose data is in memory only. */
export class CheckContainer {
  /** Random, so removing by this name can only ever hit our own container. */
  private readonly name = `msrp-backup-check-${randomBytes(8).toString('hex')}`;

  constructor(
    private readonly folder: Folder,
    private readonly memoryMb: number,
    private readonly signal: AbortSignal,
  ) {}

  /** What a killed check of this folder left behind. The caller holds the folder. */
  static async removeLeftovers(folder: Folder): Promise<number> {
    const filters = labelsOf(folder).flatMap((it) => ['--filter', `label=${it}`]);
    const found = await docker(['ps', '-aq', '--no-trunc', ...filters]);
    const ids = found.split('\n').filter(Boolean);
    for (const id of ids) await docker(['rm', '-f', '-v', id]);
    return ids.length;
  }

  /** Apart from the start, because a download may take minutes and can be interrupted. */
  private async getImage(): Promise<void> {
    const { signal } = this;
    const isHere = await docker(['image', 'inspect', '-f', '{{.Id}}', POSTGRES_IMAGE], {
      signal,
    }).then(
      () => true,
      (error: unknown) => {
        if (error instanceof ChildError) return false;
        throw error;
      },
    );
    if (!isHere) await docker(['pull', '-q', POSTGRES_IMAGE], { signal });
  }

  async start(): Promise<void> {
    await this.getImage();
    const memory = `${this.memoryMb}m`;
    this.signal.throwIfAborted();
    // Not interrupted half way: afterwards the container exists for certain and can be removed.
    await docker([
      ...[
        'run',
        '-d',
        '--name',
        this.name,
        ...labelsOf(this.folder).flatMap((it) => ['--label', it]),
      ],
      ...['--network', 'none', '--log-driver', 'none'],
      ...['--memory', memory, '--memory-swap', memory],
      ...['--tmpfs', `/var/lib/postgresql:rw,size=${this.memoryMb - SERVER_MB}m`],
      // Nobody can connect: there is no network, and the container has no password to leak.
      ...['-e', 'POSTGRES_HOST_AUTH_METHOD=trust', POSTGRES_IMAGE, 'postgres', ...SERVER],
    ]);
    const deadline = performance.now() + READY_MS;
    // Over TCP: while it prepares the data folder, the server listens on its socket only.
    const isReady = ['exec', this.name, 'pg_isready', '-q', '-h', '127.0.0.1', '-U', 'postgres'];
    for (;;) {
      const ready = await docker(isReady, { signal: this.signal }).then(
        () => true,
        (error: unknown) => {
          if (error instanceof ChildError) return false;
          throw error;
        },
      );
      if (ready) return;
      if (performance.now() > deadline)
        throw new Failure('Failed: the check database did not start');
      await pause(200, undefined, { signal: this.signal });
    }
  }

  async restore(
    database: Database,
    dump: AsyncIterable<Buffer>,
    tables: readonly string[],
  ): Promise<void> {
    await docker(['exec', this.name, 'createdb', '-U', 'postgres', '-T', 'template0', database], {
      signal: this.signal,
    });
    const restore = ['pg_restore', '--exit-on-error', '--no-owner', '--no-privileges'];
    try {
      const target = ['-U', 'postgres', '-d', database];
      await dockerInput(['exec', '-i', this.name, ...restore, ...target], dump, this.signal);
    } catch (error) {
      if (!(error instanceof ChildError)) throw error;
      const problem = classifyChildError(error.stderr, tables);
      throw new Failure(`${database} does not restore: ${childMessage(problem, error.exitCode)}`);
    }
  }

  /** The rows of a SELECT. */
  async query<T>(database: Database, select: string): Promise<T[]> {
    const psql = ['psql', '-XqAt', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', database];
    const output = await docker(['exec', '-i', this.name, ...psql], {
      input: `SELECT row_to_json(q) FROM (${select}) q;\n`,
      signal: this.signal,
    });
    return output
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as T);
  }

  /** Also after an interruption, so without the signal. */
  async remove(): Promise<void> {
    await docker(['rm', '-f', '-v', this.name]).catch((error: unknown) => {
      if (!(error instanceof ChildError) || !/no such container/i.test(error.stderr)) throw error;
    });
  }
}
