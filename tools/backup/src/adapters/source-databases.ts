import { setTimeout as pause } from 'node:timers/promises';
import { cityTilesKey, districtTilesKey } from 'geo-service/tiles';
import pg from 'pg';
import type { Clock } from '../domain/clock.ts';
import {
  awaitsAlerts,
  DATABASES,
  OWN_TABLES,
  UNSAVED_SCHEMA,
  type Database,
} from '../domain/databases.ts';
import { Failure, refuse } from '../domain/failure.ts';
import type { DatabaseEntry, Migration, Sealed } from '../domain/manifest.ts';
import {
  classifyChildError,
  isConnectionLimit,
  isNoDatabase,
  NO_CONNECTION_FREE,
  NOT_MIGRATED,
} from '../domain/messages.ts';
import type { Source } from '../domain/settings.ts';
import { ChildError, docker, dockerOutput, WHILE_INPUT_IS_OPEN } from './docker.ts';

const APPLICATION = 'msrp-backup';
const LOCK_WAIT = '60s';
const LEAVE_MS = 2_000;

/** What the snapshot of one database says about it. The dump itself comes later. */
export type DatabaseFacts = Omit<DatabaseEntry, 'dump' | keyof Sealed>;

export interface MediaObject {
  readonly mediaId: string;
  readonly key: string;
}

export const nameOf = (url: string) => decodeURIComponent(new URL(url).pathname.slice(1));
export const userOf = (url: string) => decodeURIComponent(new URL(url).username);

export async function connect(url: string, signal: AbortSignal): Promise<pg.Client> {
  signal.throwIfAborted();
  const client = new pg.Client({
    ...{ connectionString: url, application_name: APPLICATION, connectionTimeoutMillis: 10_000 },
  });
  // A lost connection also fails the next query, which reports it.
  client.on('error', () => undefined);
  await client.connect();
  return client;
}

async function rows<T extends pg.QueryResultRow>(
  client: pg.Client,
  text: string,
  values: unknown[] = [],
): Promise<T[]> {
  return (await client.query<T>(text, values)).rows;
}

export const SERVER_ID = 'SELECT system_identifier::text AS id FROM pg_control_system()';

/** The repair removes the whole database, so a table of anybody else forbids it. */
async function holdsOnlyStatistics(client: pg.Client): Promise<boolean> {
  const others = await rows(
    client,
    `SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE c.relkind IN ('r', 'p', 'm', 'f') AND n.nspname !~ '^pg_'
       AND n.nspname <> 'information_schema'
       AND n.nspname || '.' || c.relname <> ALL ($1::text[]) LIMIT 1`,
    [[...OWN_TABLES.analytics, 'drizzle.__drizzle_migrations']],
  );
  return others.length === 0;
}

async function countMigrations(client: pg.Client): Promise<number> {
  const [journal] = await rows<{ is_here: boolean }>(
    client,
    `SELECT to_regclass('drizzle.__drizzle_migrations') IS NOT NULL AS is_here`,
  );
  return journal?.is_here ? (await rows(client, MIGRATIONS)).length : 0;
}

/**
 * The addresses, the container and the services must belong together. Tells whether the database of
 * the statistics may be made new when something fails later.
 */
export async function verifySource(
  source: Source,
  signal: AbortSignal,
  noStatistics = () => refuse('ANALYTICS_DATABASE_URL is not a migrated analytics database'),
): Promise<boolean> {
  let isRepairable = false;
  const expected = await serverOfContainer(source, signal);
  for (const name of DATABASES) {
    const setting = `${name.toUpperCase()}_DATABASE_URL`;
    const client = await connect(source.databases[name], signal).catch((error: unknown) => {
      signal.throwIfAborted();
      if (isConnectionLimit(error)) throw error;
      if (name === 'analytics' && isNoDatabase(error)) throw noStatistics();
      throw refuse(`${setting}: the database does not answer or refuses the login`);
    });
    try {
      const [server] = await rows<{ id: string }>(client, SERVER_ID);
      if (server?.id !== expected) {
        throw refuse(`${setting} and BACKUP_POSTGRES_CONTAINER name different servers`);
      }
      const present = await rows<{ name: string }>(
        client,
        'SELECT name FROM unnest($1::text[]) AS name WHERE to_regclass(name) IS NOT NULL',
        [OWN_TABLES[name]],
      );
      if (name === 'analytics') isRepairable = await holdsOnlyStatistics(client);
      if (present.length < OWN_TABLES[name].length) {
        const tables = present.map((it) => it.name);
        // First: this database is healthy, and the repair would remove it.
        if (name === 'analytics' && awaitsAlerts(tables, await countMigrations(client))) {
          throw refuse(NOT_MIGRATED);
        }
        if (isRepairable) throw noStatistics();
        throw refuse(`${setting} is not a migrated ${name} database`);
      }
    } finally {
      await client.end();
    }
  }
  return isRepairable;
}

/** Asked inside the container, so that a wrong address and a wrong container are both noticed. */
export async function serverOfContainer(
  { container, databases }: Source,
  signal: AbortSignal,
  database = nameOf(databases[DATABASES[0]]),
): Promise<string> {
  const user = userOf(databases[DATABASES[0]]);
  const psql = ['psql', '-XAt', '-U', user, '-d', database, '-c', SERVER_ID];
  try {
    return (await docker(['exec', container, ...psql], { signal })).trim();
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof ChildError) {
      const problem = classifyChildError(error.stderr, []);
      if (problem.kind === 'NO_CONNECTION') {
        throw new Failure(`Failed: connecting to the databases: ${NO_CONNECTION_FREE}`);
      }
    }
    throw refuse(
      `BACKUP_POSTGRES_CONTAINER: container ${container} does not run, or it has no such database`,
    );
  }
}

/** One moment of each database, held open until it is dumped. Everything here only reads. */
export class Snapshots {
  private readonly clients = new Map<Database, pg.Client>();
  private readonly ids = new Map<Database, string>();
  private readonly times = new Map<Database, Date>();

  private constructor(
    private readonly source: Source,
    private readonly signal: AbortSignal,
  ) {
    signal.addEventListener('abort', this.onAbort, { once: true });
  }

  /** One after another, in the order that protects evidence. */
  static async open(source: Source, clock: Clock, signal: AbortSignal): Promise<Snapshots> {
    const snapshots = new Snapshots(source, signal);
    try {
      for (const name of DATABASES) await snapshots.add(name, clock);
      return snapshots;
    } catch (error) {
      await snapshots.close();
      throw error;
    }
  }

  private async add(name: Database, clock: Clock): Promise<void> {
    const client = await connect(this.source.databases[name], this.signal);
    this.clients.set(name, client);
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    this.times.set(name, clock.now());
    const [row] = await rows<{ id: string }>(client, 'SELECT pg_export_snapshot() AS id');
    this.ids.set(name, row?.id ?? '');
    await client.query(`SET LOCAL lock_timeout = '${LOCK_WAIT}'`);
    await client.query('SET LOCAL idle_in_transaction_session_timeout = 0');
  }

  private readonly onAbort = () => void this.close();

  close = async (): Promise<void> => {
    this.signal.removeEventListener('abort', this.onAbort);
    const clients = [...this.clients.values()];
    this.clients.clear();
    await Promise.all(clients.map((client) => client.end().catch(() => undefined)));
  };

  private query<T extends pg.QueryResultRow>(name: Database, text: string): Promise<T[]> {
    this.signal.throwIfAborted();
    const client = this.clients.get(name);
    if (!client) throw new Error('The snapshot is closed');
    return rows<T>(client, text);
  }

  async facts(name: Database): Promise<DatabaseFacts> {
    const [server] = await this.query<{ version: string }>(
      name,
      `SELECT current_setting('server_version') AS version`,
    );
    const extensions = await this.query<{ extname: string; extversion: string }>(
      name,
      'SELECT extname, extversion FROM pg_extension ORDER BY extname',
    );
    const migrations = await this.query<Migration>(name, MIGRATIONS);
    if (migrations.length === 0) {
      throw new Failure(`Failed: the database ${name} has no applied migrations`);
    }
    const counts: Record<string, number> = {};
    for (const { name: table, quoted, is_saved } of await this.query<TableRow>(name, TABLES)) {
      const [row] = is_saved
        ? await this.query<{ count: string }>(name, `SELECT count(*) AS count FROM ${quoted}`)
        : [{ count: '0' }];
      counts[table] = Number(row?.count);
    }
    const sequences = await this.query<{ name: string; value: string }>(name, SEQUENCES);
    return {
      takenAt: (this.times.get(name) ?? new Date(0)).toISOString(),
      serverVersion: server?.version ?? '',
      extensions: Object.fromEntries(extensions.map((it) => [it.extname, it.extversion])),
      migrations,
      rows: counts,
      sequences: Object.fromEntries(sequences.map((it) => [it.name, Number(it.value)])),
    };
  }

  /** By the pg_dump of the server itself, over its local socket: no address, no password. */
  async *dump(name: Database): AsyncGenerator<Buffer> {
    const { container, databases } = this.source;
    const command = [
      ...['pg_dump', '--format=custom', '--no-password', `--snapshot=${this.ids.get(name) ?? ''}`],
      ...[`--exclude-table-data=${UNSAVED_SCHEMA}.*`, `--lock-wait-timeout=${LOCK_WAIT}`],
      ...[`--username=${userOf(databases[name])}`, `--dbname=${nameOf(databases[name])}`],
    ];
    yield* dockerOutput(
      ['exec', '-i', container, 'sh', '-c', WHILE_INPUT_IS_OPEN, 'sh', ...command],
      this.signal,
    );
    await this.dumpHasLeft(name);
  }

  /**
   * The server closes a connection a moment after its program has ended. Without this wait the next
   * dump could need one connection more than the eight that are promised.
   */
  private async dumpHasLeft(name: Database): Promise<void> {
    const deadline = performance.now() + LEAVE_MS;
    while (performance.now() < deadline) {
      await this.query(name, 'SELECT pg_stat_clear_snapshot()');
      const left = await this.query(
        name,
        `SELECT 1 FROM pg_stat_activity
         WHERE datname = current_database() AND application_name = 'pg_dump'`,
      );
      if (left.length === 0) return;
      await pause(10, undefined, { signal: this.signal });
    }
    // Somebody else may be dumping this database. That is no reason to stop.
  }

  /** Every processed file: the file and its preview. */
  async mediaObjects(): Promise<MediaObject[]> {
    const found = await this.query<{ id: string; file_key: string; preview_key: string }>(
      'media',
      `SELECT id, file_key, preview_key FROM media
       WHERE status = 'READY' AND deleted_at IS NULL ORDER BY id`,
    );
    return found.flatMap(({ id, file_key, preview_key }) =>
      [file_key, preview_key].map((key) => ({ mediaId: id, key })),
    );
  }

  /** The archives that the live map of each city is made of. */
  async mapKeys(): Promise<string[]> {
    return mapKeysOf(await this.query<MapRow>('geo', LIVE_MAP));
  }

  async deletedAccounts(): Promise<{ count: number; latest: string | null }> {
    const [row] = await this.query<{ count: string; latest: Date | null }>(
      'identity',
      'SELECT count(*) AS count, max(deleted_at) AS latest FROM citizen WHERE deleted_at IS NOT NULL',
    );
    return { count: Number(row?.count ?? 0), latest: row?.latest?.toISOString() ?? null };
  }
}

/** Whether a file is still needed now, after its object was not found. */
export async function isStillNeeded(
  url: string,
  { mediaId, key }: MediaObject,
  signal: AbortSignal,
): Promise<boolean> {
  const client = await connect(url, signal);
  try {
    const found = await rows(
      client,
      'SELECT 1 FROM media WHERE id = $1 AND (file_key = $2 OR preview_key = $2)',
      [mediaId, key],
    );
    return found.length > 0;
  } finally {
    await client.end();
  }
}

/* The check asks the restored databases the same questions. */

interface TableRow {
  readonly name: string;
  readonly quoted: string;
  readonly is_saved: boolean;
}

/** Tables of an extension come with the extension. */
export const TABLES = `
  SELECT n.nspname || '.' || c.relname AS name, format('%I.%I', n.nspname, c.relname) AS quoted,
    n.nspname <> '${UNSAVED_SCHEMA}' AS is_saved
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind = 'r' AND n.nspname <> 'information_schema' AND n.nspname NOT LIKE 'pg\\_%'
    AND NOT EXISTS (SELECT 1 FROM pg_depend d
      WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e')
  ORDER BY 1`;

export const SEQUENCES = `
  SELECT schemaname || '.' || sequencename AS name, coalesce(last_value, 0)::text AS value
  FROM pg_sequences WHERE schemaname <> '${UNSAVED_SCHEMA}' ORDER BY 1`;

export const MIGRATIONS = `
  SELECT hash, created_at::text AS "createdAt" FROM drizzle.__drizzle_migrations ORDER BY id`;

export interface MapRow {
  readonly city_id: string;
  readonly release_id: string;
  readonly district_id: string | null;
}

export const LIVE_MAP = `
  SELECT c.id AS city_id, r.id AS release_id, d.id AS district_id
  FROM city c CROSS JOIN LATERAL (
    SELECT id FROM map_release WHERE city_id = c.id ORDER BY published_at DESC LIMIT 1
  ) r LEFT JOIN district d ON d.city_id = c.id AND d.status = 'ACTIVE'
  ORDER BY 1, 3`;

export const mapKeysOf = (found: readonly MapRow[]): string[] => [
  ...new Set(
    found.flatMap(({ city_id, release_id, district_id }) => [
      cityTilesKey(city_id, release_id),
      ...(district_id ? [districtTilesKey(city_id, release_id, district_id)] : []),
    ]),
  ),
];
