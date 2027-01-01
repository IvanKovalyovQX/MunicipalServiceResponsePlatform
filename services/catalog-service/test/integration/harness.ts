import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { requireEnv, systemClock } from '@msrp/service-kit';
import pg from 'pg';
import { CategoryAdmin } from '../../src/application/category-admin.ts';
import { DepartmentAdmin } from '../../src/application/department-admin.ts';
import { ReasonAdmin } from '../../src/application/reason-admin.ts';
import { SettingsAdmin } from '../../src/application/settings-admin.ts';
import { ThresholdAdmin } from '../../src/application/threshold-admin.ts';
import { RouteAdmin } from '../../src/application/route-admin.ts';
import { synchronise, type RunOutcome } from '../../src/application/synchronise.ts';
import { createCatalogApp } from '../../src/app.ts';
import { HttpCategoryUsage } from '../../src/infrastructure/http-category-usage.ts';
import { HttpPublishedCities } from '../../src/infrastructure/http-published-cities.ts';
import { migrateCatalogDatabase } from '../../src/infrastructure/migrate.ts';
import { openAdminPool, openReadPool, openWritePool } from '../../src/infrastructure/pools.ts';
import { PostgresCatalogReader } from '../../src/infrastructure/postgres-catalog-reader.ts';
import { PostgresWriterLock } from '../../src/infrastructure/postgres-catalog-writer.ts';
import { PostgresCategoryStore } from '../../src/infrastructure/postgres-category-store.ts';
import { PostgresDepartmentStore } from '../../src/infrastructure/postgres-department-store.ts';
import { PostgresReasonStore } from '../../src/infrastructure/postgres-reason-store.ts';
import { PostgresSettingsStore } from '../../src/infrastructure/postgres-settings-store.ts';
import { PostgresThresholdStore } from '../../src/infrastructure/postgres-threshold-store.ts';
import { PostgresRouteStore } from '../../src/infrastructure/postgres-route-store.ts';
import { keys, TestClock } from './admin-support.ts';
import { ComplaintStandIn } from './complaint-stand-in.ts';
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
  analytics: 'analytics-token',
  notification: 'notification-token',
};
/** What complaint-service expects from this service. */
export const USAGE_TOKEN = 'usage-token';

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
  ...['routing_rule', 'setting', 'rejection_reason', 'catalog_audit_log'],
];

export interface Reply {
  readonly status: number;
  readonly body: Record<string, unknown> & { items?: Record<string, unknown>[] };
}

interface InstanceOptions {
  readonly databaseUrl: string;
  readonly complaintUrl: string;
  readonly clock: TestClock;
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

  static async start({ databaseUrl, complaintUrl, clock }: InstanceOptions): Promise<Instance> {
    const pools = [openReadPool, openWritePool, openAdminPool].map((open) => open(databaseUrl));
    const [reads, writes, admins] = pools as [pg.Pool, pg.Pool, pg.Pool];
    const reader = new PostgresCatalogReader(reads);
    const app = await createCatalogApp({
      reader,
      admin: new CategoryAdmin(
        new PostgresCategoryStore(admins),
        new HttpCategoryUsage(complaintUrl, USAGE_TOKEN),
        clock,
      ),
      departments: new DepartmentAdmin(new PostgresDepartmentStore(admins), clock),
      routes: new RouteAdmin(new PostgresRouteStore(admins), clock),
      settings: new SettingsAdmin(new PostgresSettingsStore(admins), clock),
      reasons: new ReasonAdmin(new PostgresReasonStore(admins), clock),
      thresholds: new ThresholdAdmin(new PostgresThresholdStore(admins), clock),
      access: { tokens: TOKENS, assertionKey: keys.publicKey, clock: systemClock },
    });
    await app.listen(0, '127.0.0.1');
    const { port } = (app.getHttpServer() as { address(): AddressInfo }).address();
    return new Instance(
      app,
      `http://127.0.0.1:${port}`,
      reader,
      new PostgresWriterLock(writes),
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
  reasons = (cityId = A) => this.get(`/api/v1/cities/${cityId}/rejection-reasons`);
  limits = (cityId = A) => this.get(`/api/v1/cities/${cityId}/limits`);
  rules = (categoryId: string, districtId: string, cityId = A) =>
    this.get(
      `/internal/cities/${cityId}/submission-rules?categoryId=${categoryId}&districtId=${districtId}`,
      TOKENS.complaint,
    );
  allUnits = (cityId = A) => this.get(`/internal/cities/${cityId}/units`, TOKENS.identity);
}

export class Harness {
  readonly clock = new TestClock();
  readonly complaints = new ComplaintStandIn();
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
    const sql = new pg.Pool({ connectionString: url.href, max: 3 });
    sql.on('error', () => undefined);
    const h = new Harness(geo, url.href, sql, () =>
      administer(`DROP DATABASE ${name} WITH (FORCE)`),
    );
    await h.complaints.start();
    return h;
  }

  async instance(databaseUrl = this.databaseUrl): Promise<Instance> {
    const instance = await Instance.start({
      ...{ databaseUrl, complaintUrl: this.complaints.url, clock: this.clock },
    });
    this.instances.push(instance);
    return instance;
  }

  sync(instance: Instance, now = NOW): Promise<RunOutcome> {
    const published = new HttpPublishedCities(this.geo.url, 'test');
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
    await this.complaints.stop();
    await this.sql.end();
    await this.drop();
  }
}

export const ids = ({ body }: Reply) => (body.items ?? []).map(({ id }) => id);
export const names = ({ body }: Reply) =>
  (body.items ?? []).map(({ name }) => (name as { uk: string }).uk);
