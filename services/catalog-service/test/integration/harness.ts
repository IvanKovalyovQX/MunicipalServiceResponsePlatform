import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { requireEnv } from '@msrp/service-kit';
import pg from 'pg';
import { synchronise, type RunOutcome } from '../../src/application/synchronise.ts';
import { createCatalogApp } from '../../src/app.ts';
import { HttpPublishedCities } from '../../src/infrastructure/http-published-cities.ts';
import { migrateCatalogDatabase } from '../../src/infrastructure/migrate.ts';
import { openReadPool, openWritePool } from '../../src/infrastructure/pools.ts';
import { PostgresCatalogReader } from '../../src/infrastructure/postgres-catalog-reader.ts';
import { PostgresWriterLock } from '../../src/infrastructure/postgres-catalog-writer.ts';
import { GeoStandIn, type GeoCity } from './geo-stand-in.ts';

export const A = 'aaaaaaaa-0000-4000-8000-000000000001';
export const B = 'bbbbbbbb-0000-4000-8000-000000000002';
export const WEST = 'aaaaaaaa-0000-4000-8000-0000000000a1';
export const EAST = 'aaaaaaaa-0000-4000-8000-0000000000a2';
export const NORTH = 'aaaaaaaa-0000-4000-8000-0000000000a3';
export const NOW = new Date('2026-12-24T10:00:00Z');
export const TOKENS = {
  gateway: 'gateway-token',
  identity: 'identity-token',
  media: 'media-token',
  complaint: 'complaint-token',
};

const district = (id: string, uk: string, en: string) => ({ id, name: { uk, en } });
export const west = () => district(WEST, 'Західний район', 'West District');
export const east = () => district(EAST, 'Східний район', 'East District');
export const north = () => district(NORTH, 'Північний район', 'North District');
export const cities = (): GeoCity[] => [
  { id: A, districts: [west(), east()] },
  {
    id: B,
    districts: [district('bbbbbbbb-0000-4000-8000-0000000000b1', 'Перший район', 'First District')],
  },
];

const TABLES = [
  ...['catalog_state', 'city', 'district', 'department', 'category', 'unit'],
  ...['routing_rule', 'setting', 'rejection_reason'],
];

export interface Reply {
  readonly status: number;
  readonly body: Record<string, unknown> & { items?: Record<string, unknown>[] };
}

/** One instance of the service on the database of a harness. */
export class Instance {
  private constructor(
    readonly app: INestApplication,
    readonly url: string,
    readonly reader: PostgresCatalogReader,
    readonly lock: PostgresWriterLock,
    readonly close: () => Promise<void>,
  ) {}

  static async start(databaseUrl: string): Promise<Instance> {
    const pools = [openReadPool(databaseUrl), openWritePool(databaseUrl)] as const;
    const reader = new PostgresCatalogReader(pools[0]);
    const app = await createCatalogApp({ reader, tokens: TOKENS });
    await app.listen(0, '127.0.0.1');
    const { port } = (app.getHttpServer() as { address(): AddressInfo }).address();
    return new Instance(
      app,
      `http://127.0.0.1:${port}`,
      reader,
      new PostgresWriterLock(pools[1]),
      async () => {
        await app.close();
        await Promise.all(pools.map((pool) => pool.end()));
      },
    );
  }

  async get(path: string, token: string | null = TOKENS.gateway): Promise<Reply> {
    const headers: Record<string, string> = token ? { 'x-msrp-service-token': token } : {};
    const res = await fetch(`${this.url}${path}`, { headers });
    return { status: res.status, body: (await res.json()) as Reply['body'] };
  }

  units = (cityId = A, query = '') => this.get(`/api/v1/cities/${cityId}/units${query}`);
  categories = (cityId = A, query = '') => this.get(`/api/v1/cities/${cityId}/categories${query}`);
  fileLimits = (cityId = A) => this.get(`/internal/cities/${cityId}/file-limits`, TOKENS.media);
  limits = (cityId = A) => this.get(`/api/v1/cities/${cityId}/limits`);
  rules = (categoryId: string, districtId: string, cityId = A) =>
    this.get(
      `/internal/cities/${cityId}/submission-rules?categoryId=${categoryId}&districtId=${districtId}`,
      TOKENS.complaint,
    );
  allUnits = (cityId = A) => this.get(`/internal/cities/${cityId}/units`, TOKENS.identity);
}

export class Harness {
  private readonly instances: Instance[] = [];

  private constructor(
    readonly geo: GeoStandIn,
    readonly databaseUrl: string,
    readonly sql: pg.Pool,
    private readonly drop: () => Promise<void>,
  ) {}

  static async create(): Promise<Harness> {
    const base = new URL(requireEnv('CATALOG_TEST_DATABASE_URL'));
    if (base.pathname !== '/catalog_test') throw new Error('Refusing to use this database');
    const name = `catalog_test_${randomBytes(6).toString('hex')}`;
    const administer = async (statement: string) => {
      const client = new pg.Client({ connectionString: base.href });
      await client.connect();
      await client.query(statement).finally(() => client.end());
    };
    await administer(`CREATE DATABASE ${name}`);
    const url = new URL(base);
    url.pathname = `/${name}`;
    await migrateCatalogDatabase(url.href);
    const geo = new GeoStandIn();
    geo.cities = cities();
    await geo.start();
    const sql = new pg.Pool({ connectionString: url.href });
    sql.on('error', () => undefined);
    return new Harness(geo, url.href, sql, () => administer(`DROP DATABASE ${name} WITH (FORCE)`));
  }

  async instance(databaseUrl = this.databaseUrl): Promise<Instance> {
    const instance = await Instance.start(databaseUrl);
    this.instances.push(instance);
    return instance;
  }

  sync(instance: Instance, now = NOW): Promise<RunOutcome> {
    const published = new HttpPublishedCities(this.geo.url);
    return synchronise(published, instance.lock, { now: () => now });
  }

  async rows<T = Record<string, unknown>>(text: string, values: unknown[] = []): Promise<T[]> {
    return (await this.sql.query(text, values)).rows as T[];
  }

  /** Every row of every table, to prove that nothing changed. */
  async snapshot(): Promise<Record<string, unknown[]>> {
    const tables = TABLES.map(async (table) => {
      const rows = await this.rows<{ row: string }>(
        `SELECT t::text || ' ' || t.xmin::text AS row FROM ${table} t ORDER BY 1`,
      );
      return [table, rows.map(({ row }) => row)] as const;
    });
    return Object.fromEntries(await Promise.all(tables));
  }

  async close(): Promise<void> {
    await Promise.all(this.instances.map((instance) => instance.close()));
    await this.geo.stop();
    await this.sql.end();
    await this.drop();
  }
}

export const ids = ({ body }: Reply) => (body.items ?? []).map(({ id }) => id);
export const names = ({ body }: Reply) =>
  (body.items ?? []).map(({ name }) => (name as { uk: string }).uk);
