import 'reflect-metadata';
import { generateKeyPairSync, randomBytes, randomUUID } from 'node:crypto';
import type { AccessRequestPage, StaffRole, StaffUnit } from '@msrp/contracts';
import type { Notice } from '@msrp/contracts/internal';
import { ProblemError, requireEnv } from '@msrp/service-kit';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { desc, sql } from 'drizzle-orm';
import { Secret, TOTP } from 'otpauth';
import pg from 'pg';
import { expect, vi } from 'vitest';
import type { Context } from '../../src/application/context.ts';
import type { IdentityProvider } from '../../src/application/identity-provider.ts';
import { newId } from '../../src/application/ids.ts';
import { saveRole } from '../../src/application/staff-records.ts';
import { createIdentityApp } from '../../src/app.ts';
import { HttpCatalogDirectory } from '../../src/infrastructure/catalog-directory.ts';
import { openDatabase } from '../../src/infrastructure/database.ts';
import { migrateIdentityDatabase } from '../../src/infrastructure/migrate.ts';
import { openRedis, RateLimiter, type RateLimits } from '../../src/infrastructure/rate-limiter.ts';
import { emailRequest, staff } from '../../src/infrastructure/schema.ts';
import { hashPassword, LinkTokens, TotpCipher } from '../../src/infrastructure/secrets.ts';
import { readCommonPasswords, readRateLimits, readSessionWarning } from '../../src/start.ts';
import { CatalogStandIn, type TestCity } from './catalog-stand-in.ts';

export const PASSWORD = 'Sunny-Harbor-2026';
export const STAFF_PASSWORD = 'Quiet-Meadow-2026';
export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;

const DEPARTMENTS = [
  ['Служба благоустрою', 'Public amenities'],
  ['Сантехнічна служба', 'Plumbing service'],
  ['Електрослужба', 'Electrical service'],
  ['Дорожня служба', 'Road service'],
  ['Ремонтна служба', 'Repair service'],
] as const;

/** Two districts with five units each, all active, in the order of the catalog. */
const city = (id: string, letter: string): TestCity => ({
  city: { id, name: { uk: `Місто ${letter}`, en: `City ${letter}` } },
  units: ['1', '2'].flatMap((number) => {
    const districtId = randomUUID();
    return DEPARTMENTS.map(([uk, en]): StaffUnit => {
      const name = { uk: `${uk}, ${letter}${number} район`, en: `${en}, ${letter}${number}` };
      return { id: randomUUID(), state: 'ACTIVE', districtId, name };
    });
  }),
});
export const CITY_A = city('aaaaaaaa-0000-4000-8000-000000000001', 'A');
export const CITY_B = city('bbbbbbbb-0000-4000-8000-000000000002', 'B');
/** Units 0 to 4 are in the first district of a city, 5 to 9 in the second. */
export const unitOf = ({ units }: TestCity, index = 0): StaffUnit => {
  const unit = units[index];
  if (!unit) throw new Error('No such unit');
  return unit;
};

const encodeKey = (key: Buffer) => key.toString('base64url');
export const newAddress = (label = 'user') =>
  `${label}-${randomBytes(6).toString('hex')}@example.test`;

export interface HarnessOptions {
  readonly google?: IdentityProvider;
  readonly limits?: Partial<RateLimits>;
  readonly redisUrl?: string;
}

/** A new database for each test file, so that files can run in parallel and count admins. */
async function createDatabase(): Promise<{ url: string; drop: () => Promise<void> }> {
  const base = new URL(requireEnv('IDENTITY_TEST_DATABASE_URL'));
  if (base.pathname !== '/identity_test') throw new Error('Refusing to use this database');
  const database = `identity_test_${randomBytes(6).toString('hex')}`;
  const run = async (statement: string) => {
    const client = new pg.Client({ connectionString: base.href });
    await client.connect();
    await client.query(statement).finally(() => client.end());
  };
  await run(`CREATE DATABASE ${database}`);
  const url = new URL(base);
  url.pathname = `/${database}`;
  await migrateIdentityDatabase(url.href);
  return { url: url.href, drop: () => run(`DROP DATABASE ${database} WITH (FORCE)`) };
}

interface Reply {
  readonly status: number;
  readonly body: Record<string, unknown> & { code?: string };
  readonly headers: Headers;
}
export interface TestStaff {
  readonly id: string;
  readonly email: string;
  readonly secret: string;
}

export class Harness {
  private constructor(
    /** Shared with the clock and the geo stand-in. */
    readonly state: { offset: number; geoIsDown: boolean; disabledCityId: string | null },
    readonly catalog: CatalogStandIn,
    readonly app: NestExpressApplication,
    readonly context: Context,
    readonly url: string,
    readonly databaseUrl: string,
    readonly tokens: {
      readonly gateway: string;
      readonly notification: string;
      readonly complaint: string;
    },
    readonly redis: ReturnType<typeof openRedis>,
    readonly redisPrefix: string,
    readonly close: () => Promise<void>,
  ) {}

  static async create(options: HarnessOptions = {}): Promise<Harness> {
    const database = await createDatabase();
    const { db, pool } = openDatabase(database.url);
    const redis = openRedis(options.redisUrl ?? requireEnv('REDIS_URL'));
    // The service starts without waiting for Redis; most tests need it from the first request.
    if (!options.redisUrl) await vi.waitUntil(() => redis.isReady, { timeout: 5_000 });
    const prefix = `test-${randomBytes(6).toString('hex')}`;
    const limits: RateLimits = { ...readRateLimits(), publicIpMax: 10_000, ...options.limits };
    const state = { offset: 0, geoIsDown: false, disabledCityId: null };
    const start = Date.parse('2026-12-24T10:00:00Z');
    const lookUp = (id: string) => {
      if (state.geoIsDown) throw new ProblemError(502, 'UPSTREAM_UNAVAILABLE', 'geo');
      if (state.disabledCityId === id) return Promise.resolve(null);
      return Promise.resolve([CITY_A, CITY_B].find((known) => known.city.id === id)?.city ?? null);
    };
    const catalog = new CatalogStandIn([CITY_A, CITY_B]);
    await catalog.start();
    const context: Context = {
      db,
      clock: { now: () => new Date(start + state.offset) },
      limiter: new RateLimiter(redis, limits, 'test-key', prefix),
      links: new LinkTokens('test-key'),
      cipher: new TotpCipher(encodeKey(randomBytes(32)), '1'),
      geo: {
        city: async (id) => lookUp(id),
        cityForDisplay: async (id) => lookUp(id),
        isWaiting: () => Promise.resolve(false),
      },
      catalog: new HttpCatalogDirectory(catalog.url, catalog.token),
      commonPasswords: readCommonPasswords(),
      google: options.google ?? null,
      citizenWebUrl: 'http://citizen.test',
      servicePortalUrl: 'http://portal.test',
      sessionWarningSeconds: readSessionWarning(),
    };
    const { privateKey, publicKey } = generateKeyPairSync('ed25519');
    const tokens = {
      gateway: 'gateway-token',
      notification: 'notification-token',
      complaint: 'complaint-token',
    };
    const app = await createIdentityApp({
      context,
      gatewayToken: tokens.gateway,
      notificationToken: tokens.notification,
      complaintToken: tokens.complaint,
      assertionPrivateKey: privateKey,
      assertionPublicKey: publicKey,
    });
    await app.listen(0, '127.0.0.1');
    const close = async () => {
      await app.close();
      await catalog.stop();
      if (redis.isReady) {
        for await (const keys of redis.scanIterator({ MATCH: `${prefix}:*` })) {
          if (keys.length > 0) await redis.del(keys);
        }
      }
      redis.destroy();
      await pool.end();
      await database.drop();
    };
    const url = await app.getUrl();
    return new Harness(
      state,
      catalog,
      app,
      context,
      url,
      database.url,
      tokens,
      redis,
      prefix,
      close,
    );
  }

  /** Moves the clock of the service. Nothing waits. */
  advance(ms: number): void {
    this.state.offset += ms;
  }

  /** What a restart of the service does to remembered unit names. */
  forgetUnits(): void {
    const { url, token } = this.catalog;
    Object.assign(this.context, { catalog: new HttpCatalogDirectory(url, token) });
  }

  get now(): Date {
    return this.context.clock.now();
  }

  browser(ip = `10.${randomBytes(3).join('.')}`): Browser {
    return new Browser(this, ip);
  }

  /** What notification-service would send for the newest email request, or null for none. */
  async lastNotice(): Promise<{ status: number; notice: Notice; token: string } | null> {
    const { db } = this.context;
    const [row] = await db.select().from(emailRequest).orderBy(desc(emailRequest.id)).limit(1);
    if (!row) return null;
    const res = await fetch(`${this.url}/internal/email-requests/${row.id}`, {
      headers: { 'x-msrp-service-token': this.tokens.notification },
    });
    const notice = (await res.json()) as Notice;
    return { status: res.status, notice, token: tokenOf(notice) };
  }

  async linkToken(): Promise<string> {
    const token = (await this.lastNotice())?.token;
    if (!token) throw new Error('The last email has no link');
    return token;
  }

  countEmails(): Promise<number> {
    return this.context.db.$count(emailRequest);
  }

  async rows<T extends Record<string, unknown>>(query: string): Promise<T[]> {
    return (await this.context.db.execute(sql.raw(query))).rows as T[];
  }

  /** A registered resident who confirmed the address. */
  async resident(email = newAddress(), password = PASSWORD): Promise<string> {
    const browser = this.browser();
    await browser.post('/auth/register', { email, password, locale: 'uk' }, 202);
    await browser.post('/auth/email/confirm', { token: await this.linkToken(), password }, 200);
    return email;
  }

  /** A staff member with a password and 2FA, written straight to the database. */
  async staff(
    role: StaffRole,
    where: TestCity = CITY_A,
    options: {
      readonly enrolled?: boolean;
      readonly password?: string | null;
      readonly unitIds?: readonly string[];
    } = {},
  ): Promise<TestStaff> {
    const { enrolled = true, password = STAFF_PASSWORD, unitIds = [unitOf(where).id] } = options;
    const { db, cipher } = this.context;
    const id = newId(this.now);
    const email = newAddress(role.toLowerCase().replace('_', '-'));
    const secret = new Secret({ size: 20 }).base32;
    await db.transaction(async (tx) => {
      await tx.insert(staff).values({
        id,
        email,
        name: role,
        status: 'ACTIVE',
        locale: 'uk',
        createdAt: this.now,
        passwordHash: password && (await hashPassword(password)),
        ...(enrolled
          ? {
              totpSecret: cipher.encrypt(secret, id),
              totpKeyId: cipher.keyId,
              totpEnrolledAt: this.now,
            }
          : {}),
      });
      const cityId = role === 'PLATFORM_ADMIN' ? null : where.city.id;
      await saveRole(tx, id, { role, cityId, unitIds: role === 'EXECUTOR' ? unitIds : [] });
    });
    return { id, email, secret };
  }

  code(secret: string, stepOffset = 0): string {
    const timestamp = this.now.getTime() + stepOffset * 30_000;
    return new TOTP({ secret, algorithm: 'SHA1', digits: 6, period: 30 }).generate({ timestamp });
  }

  /** Signs in with password and app code. Moves the clock first, so the code is always new. */
  async signedIn(person: TestStaff): Promise<Browser> {
    this.advance(30_000);
    const browser = this.browser();
    const { email } = person;
    await browser.post('/staff/auth/login', { email, password: STAFF_PASSWORD }, 200);
    await browser.post('/staff/auth/2fa', { code: this.code(person.secret) }, 200);
    return browser;
  }

  async pendingRequest(approver: Browser, email: string) {
    const { body } = await approver.get('/staff/access-requests?limit=100', 200);
    const found = (body as unknown as AccessRequestPage).items.find((item) => item.email === email);
    if (!found) throw new Error('No pending request');
    return found;
  }
}

export const tokenOf = ({ links }: Partial<Notice>) => links?.primary?.split('#t=')[1] ?? '';

/** Keeps cookies and does the part of api-gateway: credentials, client IP and assertions. */
export class Browser {
  readonly cookies = new Map<string, string>();

  constructor(
    private readonly harness: Harness,
    readonly ip: string,
  ) {}

  get = (path: string, status?: number) => this.call('GET', path, undefined, status);
  post = (path: string, body: object = {}, status?: number) =>
    this.call('POST', path, body, status);

  async call(method: string, path: string, body?: object, expected?: number): Promise<Reply> {
    // Time never stands still between requests, so IDs made from it keep their order.
    this.harness.advance(1);
    const { url, tokens } = this.harness;
    const headers: Record<string, string> = {
      'x-msrp-service-token': tokens.gateway,
      'x-msrp-client-ip': this.ip,
      'content-type': 'application/json',
      cookie: [...this.cookies].map(([key, value]) => `${key}=${value}`).join('; '),
    };
    const assertion = await this.assertion(path);
    if (assertion) headers['x-msrp-assertion'] = assertion;
    const res = await fetch(`${url}/api/v1${path}`, {
      method,
      headers,
      redirect: 'manual',
      body: body && JSON.stringify(body),
    });
    for (const line of res.headers.getSetCookie()) {
      const [, key = '', value = ''] = /^([^=]+)=([^;]*)/.exec(line) ?? [];
      if (value === '') this.cookies.delete(key);
      else this.cookies.set(key, value);
    }
    const text = await res.text();
    if (expected !== undefined) expect(res.status, `${method} ${path}: ${text}`).toBe(expected);
    return {
      status: res.status,
      headers: res.headers,
      body: (res.headers.get('content-type')?.includes('json')
        ? JSON.parse(text)
        : {}) as Reply['body'],
    };
  }

  private async assertion(path: string): Promise<string | undefined> {
    const isStaff = path.startsWith('/staff');
    const token = this.cookies.get(isStaff ? '__Host-msrp_staff' : '__Host-msrp_resident');
    if (!token) return undefined;
    const { url, tokens } = this.harness;
    const res = await fetch(`${url}/internal/sessions/introspect`, {
      method: 'POST',
      headers: { 'x-msrp-service-token': tokens.gateway, 'content-type': 'application/json' },
      body: JSON.stringify({
        token,
        accountType: isStaff ? 'STAFF' : 'RESIDENT',
        audience: 'identity-service',
      }),
    });
    return res.ok ? ((await res.json()) as { assertion: string }).assertion : undefined;
  }
}
