import 'reflect-metadata';
import { randomBytes, randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import {
  DeleteBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { MediaItem, MediaKind } from '@msrp/contracts';
import { requireEnv, type Actor } from '@msrp/service-kit';
import { createVirtualHost, type VirtualHost } from '@msrp/test-kit';
import pg from 'pg';
import { migrateMediaDatabase } from '../../src/infrastructure/migrate.ts';
import type { S3StorageOptions } from '../../src/infrastructure/s3-storage.ts';
import type { Settings } from '../../src/settings.ts';
import { buildMediaService, startMediaService } from '../../src/start.ts';
import { CatalogStandIn, CITY_A } from './catalog-stand-in.ts';

import { Client, HOUR, keys, MINUTE, TestClock, TOKENS } from './client.ts';

export { CITY_A, CITY_B, LIMITS } from './catalog-stand-in.ts';
export * from './client.ts';

type Service = Awaited<ReturnType<typeof buildMediaService>>;

/** An instance in this process. Regular work runs only when a test calls it, or in `running`. */
export class Instance extends Client {
  constructor(
    readonly service: Service,
    url: string,
    readonly settings: Settings,
    clock: TestClock,
  ) {
    super(url, clock);
  }

  /** Uploads one file and runs jobs of its kind until nothing waits. */
  async process(actor: Actor, kind: MediaKind, bytes: Buffer): Promise<MediaItem> {
    const id = await this.upload(actor, kind, bytes);
    await this.work(kind);
    return (await this.get(actor, id)).body;
  }

  async work(kind: MediaKind): Promise<void> {
    while (await this.service.jobs.processNext(kind));
  }
}

/** A file with nothing real behind it, for tests in which its content does not matter. */
export interface Seed {
  readonly status?: 'UPLOADING' | 'PROCESSING' | 'READY' | 'FAILED';
  readonly kind?: MediaKind;
  readonly cityId?: string;
  readonly expiresAt?: Date;
}

export interface HarnessOptions {
  readonly settings?: Partial<Settings>;
  readonly storage?: Partial<S3StorageOptions>;
}

/** A database, two buckets and a broker space of its own. Nothing of development is touched. */
export class Harness {
  readonly clock = new TestClock();
  readonly catalog = new CatalogStandIn();
  private readonly instances: Instance[] = [];
  private readonly cleanups: (() => Promise<unknown>)[] = [];

  private constructor(
    readonly settings: Settings,
    readonly sql: pg.Pool,
    readonly s3: S3Client,
    readonly vhost: VirtualHost,
  ) {}

  static async create(): Promise<Harness> {
    const base = new URL(requireEnv('MEDIA_TEST_DATABASE_URL'));
    const id = randomBytes(6).toString('hex');
    const uploadBucket = `media-uploads-test-${id}`;
    const resultBucket = `media-files-test-${id}`;
    const isOwn = (bucket: string) => /-test-[0-9a-f]{12}$/.test(bucket);
    if (base.pathname !== '/media_test' || ![uploadBucket, resultBucket].every(isOwn)) {
      throw new Error('Refusing to use this database or bucket');
    }
    const name = `media_test_${id}`;
    const administer = async (statement: string) => {
      const client = new pg.Client({ connectionString: base.href });
      await client.connect();
      await client.query(statement).finally(() => client.end());
    };
    await administer(`CREATE DATABASE ${name}`);
    const url = new URL(base);
    url.pathname = `/${name}`;
    await migrateMediaDatabase(url.href);
    const vhost = await createVirtualHost('media');
    const storage = {
      endpoint: requireEnv('S3_ENDPOINT'),
      publicEndpoint: requireEnv('S3_ENDPOINT'),
      region: requireEnv('S3_REGION'),
      accessKeyId: requireEnv('S3_ACCESS_KEY'),
      secretAccessKey: requireEnv('S3_SECRET_KEY'),
      ...{ uploadBucket, resultBucket },
    };
    const { accessKeyId, secretAccessKey, endpoint, region } = storage;
    const s3 = new S3Client({
      ...{ endpoint, region, forcePathStyle: true },
      credentials: { accessKeyId, secretAccessKey },
    });
    const sql = new pg.Pool({ connectionString: url.href, max: 3 });
    sql.on('error', () => undefined);
    const settings: Settings = {
      // Names the containers and work files of this run only.
      port: 40_000 + (parseInt(id.slice(0, 6), 16) % 20_000),
      databaseUrl: url.href,
      rabbitUrl: vhost.url(),
      catalogUrl: '',
      catalogToken: 'catalog-token',
      assertionPublicKey: keys.publicKey.export({ format: 'der', type: 'spki' }).toString('base64'),
      toolsImage: requireEnv('MEDIA_TOOLS_IMAGE'),
      scanner: { host: requireEnv('CLAMAV_HOST'), port: Number(requireEnv('CLAMAV_PORT')) },
      storage,
      gatewayToken: TOKENS.gateway,
      complaintToken: TOKENS.complaint,
      ...{ retrySeconds: 1, leaseSeconds: 60, sweepSeconds: 1, cleanupSeconds: 1 },
      timeoutSeconds: { PHOTO: 60, VIDEO: 1_200 },
    };
    const h = new Harness(settings, sql, s3, vhost);
    await h.catalog.start();
    h.cleanups.push(
      () => h.catalog.stop(),
      () => sql.end(),
      () => administer(`DROP DATABASE ${name} WITH (FORCE)`),
      () => vhost.remove(),
      () => h.dropBucket(uploadBucket),
      () => h.dropBucket(resultBucket),
    );
    return h;
  }

  /** Everything a separate process of this harness needs. */
  settingsWith({ settings, storage }: HarnessOptions = {}): Settings {
    return {
      ...this.settings,
      catalogUrl: this.catalog.url,
      ...settings,
      storage: { ...this.settings.storage, ...storage },
    };
  }

  async instance(options: HarnessOptions = {}): Promise<Instance> {
    const settings = this.settingsWith(options);
    const service = await buildMediaService(settings, this.clock);
    await service.storage.prepare().catch(() => undefined);
    await service.app.listen(0, '127.0.0.1');
    const { port } = (service.app.getHttpServer() as { address(): AddressInfo }).address();
    const instance = new Instance(service, `http://127.0.0.1:${port}`, settings, this.clock);
    this.instances.push(instance);
    return instance;
  }

  /** With all its regular work, as `main.ts` starts it. */
  async running(options: HarnessOptions = {}): Promise<Instance> {
    const settings = this.settingsWith(options);
    const service = await startMediaService(settings, this.clock);
    this.cleanups.unshift(async () => {
      await service.stop();
      await rm(service.workFolder, { recursive: true, force: true });
    });
    return new Instance(service, `http://127.0.0.1:${settings.port}`, settings, this.clock);
  }

  async rows<T = Record<string, unknown>>(text: string, values: unknown[] = []): Promise<T[]> {
    return (await this.sql.query(text, values)).rows as T[];
  }
  async row<T = Record<string, unknown>>(id: string): Promise<T> {
    const [row] = await this.rows<T>('SELECT * FROM media WHERE id = $1', [id]);
    if (!row) throw new Error('No such record');
    return row;
  }
  /** A record with its objects, without uploading and processing a real file. */
  async seed(actor: Actor, seed: Seed = {}): Promise<string> {
    const { status = 'READY', kind = 'PHOTO', cityId = CITY_A } = seed;
    const id = randomUUID();
    const now = this.clock.now();
    const expiresAt = seed.expiresAt ?? new Date(now.getTime() + 24 * HOUR);
    const isReady = status === 'READY';
    const isOpen = status === 'UPLOADING' || status === 'PROCESSING';
    if (isOpen) await this.put('upload', id, Buffer.from('upload'));
    if (isReady) {
      await this.put('result', `${id}/1/file`, Buffer.from('file'));
      await this.put('result', `${id}/1/preview`, Buffer.from('preview'));
    }
    await this.rows(
      `INSERT INTO media (id, owner_type, owner_id, city_id, kind, status, reason, size,
         limit_bytes, original_key, file_key, preview_key, created_at, upload_expires_at,
         expires_at, completed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 1000, 10485760, $8, $9, $10, $11, $12, $13, $14)`,
      [
        ...[id, actor.type, actor.accountId, cityId, kind, status],
        ...[status === 'FAILED' ? 'DAMAGED' : null, isOpen ? id : null],
        ...(isReady ? [`${id}/1/file`, `${id}/1/preview`] : [null, null]),
        ...[now, new Date(now.getTime() + 15 * MINUTE), expiresAt],
        status === 'UPLOADING' ? null : now,
      ],
    );
    return id;
  }
  /** Every object of a file, in both buckets. */
  objectsOf = async (id: string) => [
    ...(await this.objects('upload', id)),
    ...(await this.objects('result', id)),
  ];
  /** Changes one column of a record, for example to let time pass. */
  set = (id: string, column: string, value: unknown) =>
    this.rows(`UPDATE media SET ${column} = $2 WHERE id = $1`, [id, value]);
  events = () =>
    this.rows<{ type: string; payload: object }>(
      'SELECT type, payload FROM outbox ORDER BY occurred_at, id',
    );

  async objects(bucket: 'upload' | 'result', prefix = ''): Promise<string[]> {
    const Bucket = this.settings.storage[`${bucket}Bucket`];
    const page = await this.s3.send(new ListObjectsV2Command({ Bucket, Prefix: prefix }));
    return (page.Contents ?? []).map(({ Key }) => Key ?? '');
  }
  put(bucket: 'upload' | 'result', key: string, body: Buffer) {
    const Bucket = this.settings.storage[`${bucket}Bucket`];
    return this.s3.send(new PutObjectCommand({ Bucket, Key: key, Body: body }));
  }
  async read(key: string): Promise<Buffer> {
    const Bucket = this.settings.storage.resultBucket;
    const { Body } = await this.s3.send(new GetObjectCommand({ Bucket, Key: key }));
    return Buffer.from((await Body?.transformToByteArray()) ?? []);
  }

  async close(): Promise<void> {
    for (const { service } of this.instances) {
      service.jobs.stop();
      await service.app.close();
      await service.pool.end();
      await rm(service.workFolder, { recursive: true, force: true });
    }
    for (const clean of this.cleanups) await clean();
  }

  private async dropBucket(Bucket: string): Promise<void> {
    if (!/-test-[0-9a-f]{12}$/.test(Bucket)) throw new Error('Not a test bucket');
    try {
      // MinIO hides an object while others have its name as their folder, so one pass can miss it.
      for (let pass = 0; pass < 3; pass++) {
        const page = await this.s3.send(new ListObjectsV2Command({ Bucket }));
        for (const { Key } of page.Contents ?? []) {
          await this.s3.send(new DeleteObjectCommand({ Bucket, Key }));
        }
      }
      await this.s3.send(new DeleteBucketCommand({ Bucket }));
    } catch (error) {
      // Never created, because the test ran without storage.
      if ((error as Error).name !== 'NoSuchBucket') throw error;
    }
  }
}
