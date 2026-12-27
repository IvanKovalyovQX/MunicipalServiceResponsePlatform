import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { cp, mkdir, mkdtemp, readdir, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import {
  CopyObjectCommand,
  CreateBucketCommand,
  ListObjectsV2Command,
  type S3Client,
} from '@aws-sdk/client-s3';
import { unseal, unsealText } from '../../src/adapters/sealed-files.ts';
import { BackupKey, ROLES } from '../../src/domain/crypto.ts';
import { DATABASES, type Database } from '../../src/domain/databases.ts';
import type { Manifest } from '../../src/domain/manifest.ts';
import {
  docker,
  PREFIX,
  startBroker,
  startMinio,
  startPostgres,
  type BrokerContainer,
  type MinioContainer,
  type PostgresContainer,
} from './containers.ts';
import {
  CANARY,
  DataD,
  MIGRATE,
  withPool,
  type Buckets,
  type Filled,
  type Urls,
} from './data-d.ts';
import { Running, type Env, type Result, type RunOptions } from './run.ts';
import { freePort, SERVICES, portSetting } from './services.ts';

const byDatabase = <T>(value: (name: Database) => T) =>
  Object.fromEntries(DATABASES.map((name) => [name, value(name)])) as Record<Database, T>;

export async function objectKeys(s3: S3Client, Bucket: string): Promise<string[]> {
  const page = await s3.send(new ListObjectsV2Command({ Bucket }));
  return (page.Contents ?? []).map(({ Key }) => Key ?? '').sort();
}

/** One server and one storage of a test file, with the data "D" to copy from. */
export class World {
  readonly backupKey = randomBytes(32).toString('base64');
  readonly totpKey = randomBytes(32).toString('base64url');
  readonly ports: Set<number>;
  /** Every start of the tool in this file. */
  readonly started = new Set<Running>();
  private count = 0;
  private filled: Filled | undefined;

  private constructor(
    readonly id: string,
    readonly folder: string,
    readonly postgres: PostgresContainer,
    readonly minio: MinioContainer,
    private readonly ownBroker: BrokerContainer | null,
  ) {
    this.ports = new Set([postgres.port, minio.port, ...(ownBroker ? [ownBroker.port] : [])]);
  }

  /** The restore also asks a message broker. The other commands never do. */
  static async create({ settings = [] as string[], hasBroker = false } = {}): Promise<World> {
    const id = randomBytes(4).toString('hex');
    const folder = await realpath(await mkdtemp(join(tmpdir(), 'bktest-')));
    const [postgres, minio, broker] = await Promise.all([
      startPostgres(`${PREFIX}${id}-pg`, settings),
      startMinio(`${PREFIX}${id}-s3`),
      hasBroker ? startBroker(`${PREFIX}${id}-mq`) : null,
    ]);
    const world = new World(id, folder, postgres, minio, broker);
    try {
      await world.prepare();
    } catch (error) {
      await world.close();
      throw error;
    }
    return world;
  }

  private async prepare(): Promise<void> {
    const urls = this.urlsOf('empty');
    for (const name of DATABASES) {
      await this.administer(`CREATE DATABASE empty_${name}`);
      await MIGRATE[name](urls[name]);
      await this.administer(`CREATE DATABASE d_${name} TEMPLATE empty_${name}`);
    }
    const buckets = await this.makeBuckets('d');
    this.filled = await new DataD(this.urlsOf('d'), this.minio.s3, buckets).fill(this.totpKey);
  }

  get d(): Filled {
    if (!this.filled) throw new Error('No data yet');
    return this.filled;
  }

  get broker(): BrokerContainer {
    if (!this.ownBroker) throw new Error('This file has no broker');
    return this.ownBroker;
  }

  /** What may never be seen in plain form. */
  get needles(): Record<string, string> {
    return {
      ...CANARY,
      ...{ canary: 'canary-text', backupKey: this.backupKey, totpKey: this.totpKey },
      ...{ databasePassword: this.postgres.password, storagePassword: this.minio.secretAccessKey },
      connection: 'postgres://',
    };
  }

  private urlsOf = (prefix: string): Urls =>
    byDatabase((name) => this.postgres.url(`${prefix}_${name}`));

  administer = (statement: string) =>
    withPool(this.postgres.url('postgres'), (pool) => pool.query(statement));

  private async makeBuckets(prefix: string): Promise<Buckets> {
    const buckets = { media: `${prefix}-media`, tiles: `${prefix}-tiles` };
    for (const Bucket of [...Object.values(buckets), `${prefix}-uploads`]) {
      await this.minio.s3.send(new CreateBucketCommand({ Bucket }));
    }
    return buckets;
  }

  /** A system of its own with a copy of D, or an empty one, and an own backup folder. */
  async case({ isEmpty = false } = {}): Promise<Case> {
    const prefix = `c${(this.count += 1)}`;
    const template = isEmpty ? 'empty' : 'd';
    for (const name of DATABASES) {
      await this.administer(`CREATE DATABASE ${prefix}_${name} TEMPLATE ${template}_${name}`);
    }
    const buckets = await this.makeBuckets(prefix);
    if (!isEmpty) {
      const { s3 } = this.minio;
      for (const kind of ['media', 'tiles'] as const) {
        for (const Key of await objectKeys(s3, `d-${kind}`)) {
          const CopySource = `d-${kind}/${Key}`;
          await s3.send(new CopyObjectCommand({ Bucket: buckets[kind], Key, CopySource }));
        }
      }
      await s3.send(
        new CopyObjectCommand({
          ...{ Bucket: `${prefix}-uploads`, Key: 'upload' },
          CopySource: `d-media/${this.d.report}/1/file`,
        }),
      );
    }
    const root = join(this.folder, prefix);
    await mkdir(join(root, 'backups'), { recursive: true, mode: 0o700 });
    return new Case(this, root, new DataD(this.urlsOf(prefix), this.minio.s3, buckets));
  }

  /**
   * An empty system for a restore: databases without tables, no buckets, an own broker space and
   * ports that nobody uses. It has the backup folder of `source`.
   */
  async target(source: Case): Promise<Target> {
    const prefix = `t${(this.count += 1)}`;
    for (const name of DATABASES) {
      await this.administer(`CREATE DATABASE ${prefix}_${name} TEMPLATE template0`);
    }
    await this.broker.addVhost(prefix);
    const ports: Record<string, string> = {};
    for (const name of SERVICES) {
      const port = await freePort();
      this.ports.add(port);
      ports[portSetting(name)] = String(port);
    }
    const root = join(this.folder, prefix);
    await mkdir(root);
    const buckets = { media: `${prefix}-media`, tiles: `${prefix}-tiles` };
    const data = new DataD(this.urlsOf(prefix), this.minio.s3, buckets);
    const extra = {
      ...{ MEDIA_UPLOAD_BUCKET: `${prefix}-uploads`, RABBITMQ_URL: this.broker.url(prefix) },
      ...ports,
    };
    return new Target(this, root, data, source.folder, prefix, extra);
  }

  async close(): Promise<void> {
    await Promise.all([...this.started].map((it) => it.stop()));
    const { stdout, stderr } = await logsOf(this.postgres.id);
    await Promise.all([this.postgres.remove(), this.minio.remove(), this.ownBroker?.remove()]);
    await rm(this.folder, { recursive: true, force: true });
    // A program that the tool starts in the container of the server must never restart the server.
    if (/terminating any other active server processes/.test(stdout + stderr)) {
      throw new Error('The database server crashed during these tests');
    }
  }
}

export class Case {
  constructor(
    readonly world: World,
    readonly root: string,
    readonly data: DataD,
    readonly folder = join(root, 'backups'),
  ) {}

  get env(): Env {
    const { minio, postgres, backupKey } = this.world;
    const { urls, buckets } = this.data;
    return {
      ...Object.fromEntries(DATABASES.map((it) => [`${it.toUpperCase()}_DATABASE_URL`, urls[it]])),
      ...{ S3_ENDPOINT: minio.endpoint, S3_REGION: 'us-east-1' },
      ...{ S3_ACCESS_KEY: minio.accessKeyId, S3_SECRET_KEY: minio.secretAccessKey },
      ...{ MEDIA_BUCKET: buckets.media, TILES_BUCKET: buckets.tiles, TOTP_KEY_ID: '1' },
      ...{ BACKUP_DIR: this.folder, BACKUP_KEY: backupKey, BACKUP_CHECK_MEMORY_MB: '1024' },
      BACKUP_POSTGRES_CONTAINER: postgres.name,
    };
  }

  /** The settings that check may have: no source of the data at all. */
  get checkEnv(): Env {
    const { BACKUP_DIR, BACKUP_KEY, BACKUP_CHECK_MEMORY_MB, TOTP_KEY_ID } = this.env;
    const TOTP_ENCRYPTION_KEY = this.world.totpKey;
    return { BACKUP_DIR, BACKUP_KEY, BACKUP_CHECK_MEMORY_MB, TOTP_KEY_ID, TOTP_ENCRYPTION_KEY };
  }

  async start(args: string | readonly string[], options?: RunOptions): Promise<Running> {
    const list = typeof args === 'string' ? [args] : args;
    const settings = list[0] === 'check' ? this.checkEnv : this.env;
    const { ports, started } = this.world;
    const running = await Running.start(this.root, list, settings, ports, options);
    started.add(running);
    return running;
  }

  async run(args: string | readonly string[], options?: RunOptions): Promise<Result> {
    return (await this.start(args, options)).done;
  }

  /** The same system with a copy of its backup folder, for example to damage it. */
  async copy(): Promise<Case> {
    const root = await mkdtemp(join(this.root, 'copy-'));
    await cp(this.folder, join(root, 'backups'), { recursive: true });
    return new Case(this.world, root, this.data);
  }

  manifest = async (set?: string): Promise<Manifest> => {
    const name = set ?? (await this.sets()).at(-1) ?? '';
    const key = new BackupKey(Buffer.from(this.world.backupKey, 'base64'));
    const path = join(this.folder, 'sets', name, 'manifest.enc');
    return JSON.parse(await unsealText(path, key, ROLES.manifest(name))) as Manifest;
  };

  /** The plain dump of a set, only in memory. */
  dump = async (database: Database, name?: string): Promise<Buffer> => {
    const set = name ?? (await this.sets()).at(-1) ?? '';
    const key = new BackupKey(Buffer.from(this.world.backupKey, 'base64'));
    const path = join(this.folder, 'sets', set, `${database}.dump.enc`);
    const chunks: Buffer[] = [];
    for await (const chunk of unseal(path, key, ROLES.dump(set, database))) chunks.push(chunk);
    return Buffer.concat(chunks);
  };

  folderId = async () =>
    (await readFile(join(this.folder, '.msrp-backup'), 'utf8')).trim().split(' ')[1] ?? '';

  sets = async () => (await readdir(join(this.folder, 'sets'))).sort();
  storedFiles = async () => (await readdir(join(this.folder, 'files'))).sort();
}

/** Where a backup is restored to. */
export class Target extends Case {
  constructor(
    world: World,
    root: string,
    data: DataD,
    folder: string,
    readonly name: string,
    private readonly extra: Env,
  ) {
    super(world, root, data, folder);
  }

  override get env(): Env {
    return { ...super.env, ...this.extra, TOTP_KEY_ID: undefined };
  }

  /** The same system reached through a gate in front of its server. */
  behind(port: number): Env {
    const moved = Object.entries(this.env).map(([name, value]) => {
      if (!value || !name.endsWith('_DATABASE_URL')) return [name, value];
      const url = new URL(value);
      url.port = String(port);
      return [name, url.href];
    });
    return Object.fromEntries(moved) as Env;
  }

  /** What the services would read. */
  envFileWith = (key = this.world.totpKey, id = '1') =>
    `TOTP_ENCRYPTION_KEY=${key}\nTOTP_KEY_ID=${id}\n`;

  override start(args: string | readonly string[], options: RunOptions = {}): Promise<Running> {
    return super.start(args, { envFile: this.envFileWith(), ...options });
  }

  /** The command with the name typed as asked. */
  restore = (set: string, options: RunOptions = {}, ...more: string[]): Promise<Result> =>
    this.run(['restore', '--set', set, ...more], { input: `${set}\n`, ...options });
  startRestore = (set: string, options: RunOptions = {}): Promise<Running> =>
    this.start(['restore', '--set', set], { input: `${set}\n`, ...options });
}

const logsOf = (id: string) =>
  promisify(execFile)('docker', ['logs', id], { maxBuffer: 64 * 1024 * 1024 });

/** Containers of checks of this backup folder. */
export const checkContainers = async (folderId: string) =>
  (await docker('ps', '-aq', '--filter', `label=msrp.backup.folder=${folderId}`))
    .split('\n')
    .filter(Boolean);
