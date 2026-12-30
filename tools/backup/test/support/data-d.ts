import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { PutObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import {
  addEvent,
  complaint,
  ComplaintFixture,
  insertComplaint,
  insertLog,
} from 'complaint-service/test-fixture';
import { cityTilesKey, districtTilesKey, MAP_DATA_VERSION } from 'geo-service/tiles';
import { TotpCipher } from 'identity-service/totp-cipher';
import pg from 'pg';
import { MIGRATE } from '../../src/adapters/migrations.ts';
import { DATABASES, type Database } from '../../src/domain/databases.ts';

export type Urls = Readonly<Record<Database, string>>;
export interface Buckets {
  readonly media: string;
  readonly tiles: string;
}

/** Values that must never be seen outside the encrypted files. */
export const CANARY = {
  email: 'backup-canary@example.org',
  staffName: 'Canary Executor',
  text: 'canary-text backup',
};
export const CITY = '10000000-0000-4000-8000-000000000001';
export const DISTRICT = '10000000-0000-4000-8000-000000000002';
const STAFF = '10000000-0000-4000-8000-000000000003';
const CITIZEN = '10000000-0000-4000-8000-000000000004';
const OTHER = '10000000-0000-4000-8000-000000000005';

export { MIGRATE };

export async function withPool<T>(url: string, work: (pool: pg.Pool) => Promise<T>): Promise<T> {
  const pool = new pg.Pool({ connectionString: url, max: 3 });
  pool.on('error', () => undefined);
  try {
    return await work(pool);
  } finally {
    await pool.end();
  }
}

/** One system: its databases, its buckets, and work in it as the services do it. */
export class DataD {
  readonly photos = new Map<string, Buffer>();
  private readonly kept = new Map<Database, pg.Pool>();

  constructor(
    readonly urls: Urls,
    readonly s3: S3Client,
    readonly buckets: Buckets,
  ) {}

  /** Keeps its connections until `release`. Large data would use up the ports of the computer. */
  keepConnections(): void {
    for (const database of DATABASES) {
      const pool = new pg.Pool({ connectionString: this.urls[database], max: 8 });
      pool.on('error', () => undefined);
      this.kept.set(database, pool);
    }
  }
  async release(): Promise<void> {
    for (const pool of this.kept.values()) await pool.end();
    this.kept.clear();
  }
  private use<T>(database: Database, work: (pool: pg.Pool) => Promise<T>): Promise<T> {
    const pool = this.kept.get(database);
    return pool ? work(pool) : withPool(this.urls[database], work);
  }

  sql = (database: Database, text: string, values: unknown[] = []) =>
    this.use(database, async (pool) => (await pool.query(text, values)).rows as unknown[]);

  put = (bucket: string, key: string, body: Buffer) =>
    this.s3.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body }));

  /** A processed photo that nobody has attached yet. */
  async addPhoto(owner: 'STAFF' | 'RESIDENT' = 'RESIDENT', size = 4_000): Promise<string> {
    const id = randomUUID();
    const content = randomBytes(size);
    this.photos.set(id, content);
    await this.put(this.buckets.media, `${id}/1/file`, content);
    await this.put(this.buckets.media, `${id}/1/preview`, randomBytes(1_200));
    await this.sql(
      'media',
      `INSERT INTO media (id, owner_type, owner_id, city_id, kind, status, size, limit_bytes,
         file_key, preview_key, created_at, upload_expires_at, expires_at, completed_at)
       VALUES ($1, $2, $3, $4, 'PHOTO', 'READY', 1000, 10485760, $5, $6, now(), now(),
         now() + interval '1 day', now())`,
      [
        ...[id, owner, owner === 'STAFF' ? STAFF : CITIZEN, CITY],
        ...[`${id}/1/file`, `${id}/1/preview`],
      ],
    );
    return id;
  }

  private attach = (mediaId: string, complaintId: string, resolutionNo: number | null) =>
    this.sql(
      'media',
      `UPDATE media SET complaint_id = $2, purpose = $3, resolution_no = $4, expires_at = NULL
       WHERE id = $1`,
      [mediaId, complaintId, resolutionNo === null ? 'REPORT' : 'EVIDENCE', resolutionNo],
    );

  async submit(number: number, description: string, report: readonly string[] = []) {
    const id = randomUUID();
    const row = complaint('OPEN', {
      ...{ id, number, description, authorId: CITIZEN, cityId: CITY, districtId: DISTRICT },
      ...{ objectId: OTHER, categoryId: OTHER, unitId: OTHER, version: 1, createdAt: new Date() },
    });
    await this.use('complaint', async (pool) => {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await insertComplaint(client, row);
        await insertLog(client, {
          ...{ complaintId: id, actor: { type: 'RESIDENT' }, action: 'submit' },
          ...{ fromStatus: null, toStatus: 'OPEN', payload: {}, createdAt: new Date() },
        });
        for (const [index, mediaId] of report.entries()) {
          await client.query(
            `INSERT INTO complaint_media (complaint_id, media_id, position, media_type, kind, status)
             VALUES ($1, $2, $3, 'PHOTO', 'REPORT', 'READY')`,
            [id, mediaId, index + 1],
          );
        }
        const { cityId, districtId, categoryId, unitId } = row;
        const data = { complaintId: id, cityId, districtId, categoryId, unitId };
        await addEvent(client, { type: 'complaint.created.v1', data }, randomUUID(), row.createdAt);
        await client.query('COMMIT');
      } finally {
        // After a failure it still has an open transaction.
        client.release(true);
      }
    });
    for (const mediaId of report) await this.attach(mediaId, id, null);
    return id;
  }

  /** Work by the domain of complaint-service that needs no files, with its events. */
  private work = (change: (fixture: ComplaintFixture) => Promise<unknown>, mediaUrl = '') =>
    this.use('complaint', (pool) =>
      change(new ComplaintFixture({ pool, mediaUrl, mediaToken: 'token', hasEvents: true })),
    );
  take = (id: string) => this.work((it) => it.take(id, { staffId: STAFF }));
  reopen = (id: string) => this.work((it) => it.reopen(id, 'Not solved at all'));
  reject = (id: string) =>
    this.work(async (it) => {
      await it.take(id, { staffId: STAFF });
      await it.reject(id, { staffId: STAFF, reason: 'SPAM', comment: 'Not of the city' });
    });

  /** Taken and closed by the domain of complaint-service, with one new evidence photo. */
  async close(id: string): Promise<string> {
    const mediaId = await this.addPhoto('STAFF');
    const server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk));
      req.on('end', () => {
        void (async () => {
          let answer: object = {};
          if (req.url?.endsWith('/query')) {
            const fact = { id: mediaId, kind: 'PHOTO', status: 'READY', ownerId: STAFF };
            answer = { items: [fact] };
          } else {
            const body = JSON.parse(Buffer.concat(chunks).toString()) as { resolutionNo: number };
            await this.attach(mediaId, id, body.resolutionNo);
          }
          res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(answer));
        })();
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const mediaUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      await this.work(async (fixture) => {
        await fixture.take(id, { staffId: STAFF });
        await fixture.close(id, { staffId: STAFF, mediaIds: [mediaId] });
      }, mediaUrl);
    } finally {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
    return mediaId;
  }

  async publishMap(): Promise<string[]> {
    const release = randomUUID();
    const square = `ST_GeomFromText('MULTIPOLYGON(((30 50,31 50,31 51,30 51,30 50)))', 4326)`;
    const name = { uk: 'Місто', en: 'City' };
    await this.sql(
      'geo',
      `INSERT INTO city (id, name, timezone, boundary, status)
       VALUES ($1, $2, 'Europe/Kyiv', ${square}, 'ACTIVE') ON CONFLICT DO NOTHING`,
      [CITY, name],
    );
    await this.sql(
      'geo',
      `INSERT INTO district (id, city_id, name, boundary, status)
       VALUES ($1, $2, $3, ${square}, 'ACTIVE') ON CONFLICT DO NOTHING`,
      [DISTRICT, CITY, name],
    );
    await this.sql(
      'geo',
      `INSERT INTO map_release (id, city_id, published_at, data_version) VALUES ($1, $2, now(), $3)`,
      [release, CITY, MAP_DATA_VERSION],
    );
    await this.sql(
      'geo',
      `INSERT INTO osm_import.object (city_id, type, osm_type, osm_id, geometry)
       SELECT $1, 'BUILDING', 'way', n, ${square} FROM generate_series(1, 3) n`,
      [CITY],
    );
    const keys = [cityTilesKey(CITY, release), districtTilesKey(CITY, release, DISTRICT)];
    for (const key of keys) await this.put(this.buckets.tiles, key, randomBytes(3_000));
    return keys;
  }

  async addPeople(totpKey: string): Promise<void> {
    await this.sql(
      'identity',
      `INSERT INTO citizen (id, email, locale, created_at) VALUES ($1, $2, 'uk', now())`,
      [CITIZEN, CANARY.email],
    );
    const stored = new TotpCipher(totpKey, '1').encrypt('JBSWY3DPEHPK3PXP', STAFF);
    await this.sql(
      'identity',
      `INSERT INTO staff (id, email, name, status, locale, totp_secret, totp_key_id,
         totp_enrolled_at, created_at)
       VALUES ($1, 'canary-staff@example.org', $2, 'ACTIVE', 'uk', $3, '1', now(), now())`,
      [STAFF, CANARY.staffName, stored],
    );
    await this.sql(
      'identity',
      `INSERT INTO staff_audit_log (id, subject_type, subject_id, action, old, new, created_at)
       VALUES ($1, 'STAFF', $2, 'ENROLLED', '{}', '{}', now())`,
      [randomUUID(), STAFF],
    );
  }

  /** All of "D" in the criteria. */
  async fill(totpKey: string): Promise<Filled> {
    await this.addPeople(totpKey);
    const mapKeys = await this.publishMap();
    await this.sql('catalog', 'INSERT INTO city (id, published) VALUES ($1, true)', [CITY]);
    await this.sql(
      'catalog',
      `INSERT INTO catalog_audit_log (id, actor_id, city_id, entity_type, entity_id, action, created_at)
       VALUES ($1, $2, $3, 'CATEGORY', $1, 'ADDED', now())`,
      [randomUUID(), STAFF, CITY],
    );
    await this.sql(
      'notification',
      `INSERT INTO delivery (event_id, correlation_id, kind, reference_id, status, next_attempt_at, created_at)
       VALUES ($1, $1, 'EMAIL', $1, 'PENDING', now(), now())`,
      [randomUUID()],
    );
    const report = await this.addPhoto();
    const open = await this.submit(100_001, CANARY.text, [report]);
    const closed = await this.submit(100_002, 'A second problem');
    const evidence = await this.close(closed);
    const unattached = await this.addPhoto();
    return { open, closed, report, evidence, unattached, mapKeys };
  }
}

export interface Filled {
  readonly open: string;
  readonly closed: string;
  readonly report: string;
  readonly evidence: string;
  readonly unattached: string;
  readonly mapKeys: readonly string[];
}
