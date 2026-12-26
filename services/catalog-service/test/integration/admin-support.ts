import { generateKeyPairSync, randomUUID } from 'node:crypto';
import type {
  AdminCategory,
  AdminCategoryRouting,
  AdminDepartment,
  AdminRejectionReason,
  AdminRoutingRule,
  ChangeCategory,
  ChangeRejectionReason,
  CitySettings,
  LocalizedText,
  Problem,
} from '@msrp/contracts';
import {
  ASSERTION_HEADER,
  SERVICE_TOKEN_HEADER,
  signAssertion,
  systemClock,
  type Actor,
  type Clock,
  type StaffActor,
} from '@msrp/service-kit';
import { expect, vi } from 'vitest';
import { A, TOKENS, type Harness } from './harness.ts';

export const keys = generateKeyPairSync('ed25519');

/** Fixed when a test sets it, otherwise the present. */
export class TestClock implements Clock {
  private fixed: Date | null = null;
  now = () => this.fixed ?? new Date();
  set(time: Date | null): void {
    this.fixed = time;
  }
}

export const staffActor = (over: Partial<StaffActor> = {}): StaffActor => ({
  ...{ type: 'STAFF', role: 'PLATFORM_ADMIN', accountId: randomUUID(), cityId: null },
  ...{ unitIds: [], revision: 1, sessionId: randomUUID() },
  sessionStartedAt: '2026-12-26T00:00:00.000Z',
  ...over,
});

export interface AdminReply {
  readonly status: number;
  readonly body: Record<string, unknown>;
  readonly cacheControl: string | null;
}
export interface CallOptions {
  readonly actor?: Actor | null;
  readonly token?: string | null;
  readonly audience?: string;
  readonly clock?: Clock;
}
export const text = (uk: string, en: string): LocalizedText => ({ uk, en });
export const problem = ({ body }: AdminReply) => body as unknown as Problem;
/** Status, code and what is wrong with which field. */
export const refusalOf = (reply: AdminReply) => [
  reply.status,
  problem(reply).code,
  ...(problem(reply).errors ?? []).map(({ field, reason }) => `${field} ${reason}`),
];

/** A platform admin, as the gateway passes them on. */
export class Admin {
  readonly actor = staffActor();

  constructor(
    private readonly h: Harness,
    readonly url: string,
  ) {}

  async call(method: string, path: string, body?: unknown, options: CallOptions = {}) {
    const { actor = this.actor, token = TOKENS.gateway } = options;
    const { audience = 'catalog-service', clock = systemClock } = options;
    const response = await fetch(`${this.url}/api/v1/admin${path}`, {
      method,
      headers: {
        ...(token !== null && { [SERVICE_TOKEN_HEADER]: token }),
        ...(actor && {
          [ASSERTION_HEADER]: signAssertion(actor, audience, keys.privateKey, clock),
        }),
        ...(body !== undefined && { 'content-type': 'application/json' }),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    const answer = await response.text();
    return {
      status: response.status,
      body: (answer ? JSON.parse(answer) : {}) as Record<string, unknown>,
      cacheControl: response.headers.get('cache-control'),
    } satisfies AdminReply;
  }

  list = (cityId = A, query = '') => this.call('GET', `/cities/${cityId}/categories${query}`);
  departments = (cityId = A, query = '') =>
    this.call('GET', `/cities/${cityId}/departments${query}`);
  post = (body: unknown, cityId = A) => this.call('POST', `/cities/${cityId}/categories`, body);
  put = (id: string, body: unknown) => this.call('PUT', `/categories/${id}`, body);
  delete = (id: string, version: number | string) =>
    this.call('DELETE', `/categories/${id}?version=${version}`);

  /** The category as the admin sees it, by its English name. */
  async see(name: string, cityId = A): Promise<AdminCategory> {
    const { body } = await this.list(cityId, '?limit=100');
    const found = (body.items as AdminCategory[]).find((it) => it.name.en === name);
    if (!found) throw new Error(`No category ${name}`);
    return found;
  }
  postDepartment = (body: unknown, cityId = A) =>
    this.call('POST', `/cities/${cityId}/departments`, body);
  putDepartment = (id: string, body: unknown) => this.call('PUT', `/departments/${id}`, body);
  deleteDepartment = (id: string, version: number | string) =>
    this.call('DELETE', `/departments/${id}?version=${version}`);

  /** The department as the admin sees it, by its English name. */
  async seeDepartment(name: string, cityId = A): Promise<AdminDepartment> {
    const { body } = await this.departments(cityId, '?limit=100');
    const found = (body.items as AdminDepartment[]).find((it) => it.name.en === name);
    if (!found) throw new Error(`No department ${name}`);
    return found;
  }
  department = async (name: string, cityId = A) => (await this.seeDepartment(name, cityId)).id;
  async addedDepartment(name = GREEN): Promise<AdminDepartment> {
    return done<AdminDepartment>(await this.postDepartment({ name }), 201);
  }

  routing = (cityId = A, query = '') => this.call('GET', `/cities/${cityId}/routing-rules${query}`);
  units = (cityId = A, query = '') => this.call('GET', `/cities/${cityId}/units${query}`);
  putRoute = (categoryId: string, districtId: string, body: unknown) =>
    this.call('PUT', `/categories/${categoryId}/routing-rules/${districtId}`, body);

  /** The route as the admin sees it. */
  async seeRoute(categoryId: string, districtId: string): Promise<AdminRoutingRule> {
    const { body } = await this.routing(A, '?limit=100');
    const category = (body.items as AdminCategoryRouting[]).find(({ id }) => id === categoryId);
    const rule = category?.rules.find(({ district }) => district.id === districtId);
    if (!rule) throw new Error('No such route');
    return rule;
  }
  /** A change with what is seen now. A step of the preparation. */
  async routed(categoryId: string, districtId: string, unitId: string | null) {
    const seenUnitId = (await this.seeRoute(categoryId, districtId)).unit?.id ?? null;
    const reply = await this.putRoute(categoryId, districtId, { seenUnitId, unitId });
    return done<AdminRoutingRule>(reply, 200);
  }

  reasons = (cityId = A, query = '') =>
    this.call('GET', `/cities/${cityId}/rejection-reasons${query}`);
  postReason = (body: unknown, cityId = A) =>
    this.call('POST', `/cities/${cityId}/rejection-reasons`, body);
  putReason = (id: string, body: unknown) => this.call('PUT', `/rejection-reasons/${id}`, body);
  async allReasons(cityId = A): Promise<AdminRejectionReason[]> {
    const { items } = done<{ items: AdminRejectionReason[] }>(
      await this.reasons(cityId, '?limit=100'),
      200,
    );
    return items;
  }
  /** The reason as the admin sees it, by its English name. */
  async seeReason(name: string, cityId = A): Promise<AdminRejectionReason> {
    const found = (await this.allReasons(cityId)).find((it) => it.name.en === name);
    if (!found) throw new Error(`No reason ${name}`);
    return found;
  }
  async addedReason(name = PRIVATE, cityId = A): Promise<AdminRejectionReason> {
    return done(await this.postReason({ name }, cityId), 201);
  }
  /** A change with what is seen now, by the English name. A step of the preparation. */
  async changedReason(name: string, over: Partial<ChangeRejectionReason>, cityId = A) {
    const { id, ...seen } = await this.seeReason(name, cityId);
    return done<AdminRejectionReason>(await this.putReason(id, { ...seen, ...over }), 200);
  }

  settings = (cityId = A) => this.call('GET', `/cities/${cityId}/settings`);
  putSettings = (body: unknown, cityId = A) => this.call('PUT', `/cities/${cityId}/settings`, body);
  seeSettings = async (cityId = A) => done<CitySettings>(await this.settings(cityId), 200);
  /** A change with what is seen now. */
  async savedSettings(over: Partial<CitySettings>, cityId = A): Promise<CitySettings> {
    const seen = await this.seeSettings(cityId);
    return done(await this.putSettings({ seen, wanted: { ...seen, ...over } }, cityId), 200);
  }

  /** A step of the preparation. */
  async added(name: LocalizedText, department = 'Road service'): Promise<AdminCategory> {
    const departmentId = await this.department(department);
    const reply = await this.post({ name, examples: text('Приклад', 'Example'), departmentId });
    return done(reply, 201);
  }
  async changed({ id, ...known }: AdminCategory, over: Partial<ChangeCategory>) {
    return done(await this.put(id, { ...known, ...over }), 200);
  }
  /** A new category that was disabled at `time`. */
  async disabled(name: LocalizedText, time: Date): Promise<AdminCategory> {
    const category = await this.added(name);
    this.h.clock.set(time);
    return this.changed(category, { enabled: false }).finally(() => this.h.clock.set(null));
  }
}
/** What every city starts with, in stored units. */
export const INITIAL: CitySettings = {
  ...{ resolutionHours: 336, reopenWindowHours: 168, complaintsPerDay: 10 },
  ...{ maxPhotos: 5, maxPhotoBytes: 10_485_760, maxVideos: 1, maxVideoBytes: 104_857_600 },
};
/** The rejection reason that the tests add. */
export const PRIVATE = text('Приватна територія', 'Private property');
/** The department that the tests add. */
export const GREEN = text('Служба озеленення', 'Green spaces service');

function done<T = AdminCategory>({ status, body }: AdminReply, wanted: number): T {
  if (status !== wanted) throw new Error(`Refused: ${status} ${JSON.stringify(body)}`);
  return body as unknown as T;
}

export const ago = (ms: number) => new Date(Date.now() - ms);

/** Where complaints of a category go, by English names of the district and the department. */
export async function routesOf(h: Harness, categoryId: string): Promise<Record<string, string>> {
  const rows = await h.rows<{ place: string; unit: string }>(
    `SELECT place.name->>'en' AS place, concat(p.name->>'en', ', ', d.name->>'en') AS unit
     FROM routing_rule r JOIN district place ON place.id = r.district_id
     JOIN unit u ON u.id = r.unit_id JOIN department p ON p.id = u.department_id
     JOIN district d ON d.id = u.district_id
     WHERE r.category_id = $1 ORDER BY 1`,
    [categoryId],
  );
  return Object.fromEntries(rows.map(({ place, unit }) => [place, unit]));
}

/** Resolves when the database shows that `wanted` connections wait for a lock. */
export const untilWaiting = (h: Harness, wanted: number) =>
  vi.waitUntil(
    async () => {
      const [row] = await h.rows<{ n: number }>(
        `SELECT count(*)::int AS n FROM pg_stat_activity
         WHERE datname = current_database() AND wait_event_type = 'Lock'`,
      );
      return row?.n === wanted;
    },
    { timeout: 1_700, interval: 5 },
  );

/**
 * Stops every transaction after it has written to `table`, until the gate is opened. Open it at
 * once: an admin statement may take 2 s and an admin transaction 3 s.
 */
export async function closeGate(
  h: Harness,
  table: string,
  event: 'INSERT' | 'UPDATE' = 'INSERT',
): Promise<() => Promise<void>> {
  await h.rows(`CREATE OR REPLACE FUNCTION gate() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    PERFORM pg_advisory_xact_lock_shared(4711); RETURN NULL; END $$`);
  await h.rows(`CREATE OR REPLACE TRIGGER gate AFTER ${event} ON ${table}
    FOR EACH STATEMENT EXECUTE FUNCTION gate()`);
  const client = await h.sql.connect();
  await client.query('SELECT pg_advisory_lock(4711)');
  return async () => {
    await client.query('SELECT pg_advisory_unlock(4711)');
    client.release();
  };
}

/** The units of a department by the English name of the district, active or not. */
export async function unitsIn(h: Harness, departmentId: string): Promise<Record<string, string>> {
  const rows = await h.rows<{ place: string; id: string }>(
    `SELECT d.name->>'en' AS place, u.id FROM unit u JOIN district d ON d.id = u.district_id
     WHERE u.department_id = $1 ORDER BY 1, 2`,
    [departmentId],
  );
  // Two in one district would hide each other.
  expect(new Set(rows.map(({ place }) => place)).size).toBe(rows.length);
  return Object.fromEntries(rows.map(({ place, id }) => [place, id]));
}

/** Resolves when `wanted` connections wait, and opens the gate when they never do. */
export async function waitingOr(h: Harness, wanted: number, open: () => Promise<void>) {
  await untilWaiting(h, wanted).catch(async (error: unknown) => {
    await open();
    throw error;
  });
}

/** Everything that was logged while `work` ran. */
export async function logged<T>(work: () => Promise<T>): Promise<[T, Record<string, unknown>[]]> {
  const lines: string[] = [];
  const spy = vi.spyOn(console, 'error').mockImplementation((line: string) => lines.push(line));
  try {
    return [await work(), lines.map((line) => JSON.parse(line) as Record<string, unknown>)];
  } finally {
    spy.mockRestore();
  }
}

/** The request is refused like this, and no row of any table changes. */
export async function expectRefused(
  h: Harness,
  send: () => Promise<AdminReply>,
  refusal: readonly unknown[],
): Promise<void> {
  const before = await h.snapshot();
  expect(refusalOf(await send())).toEqual(refusal);
  expect(await h.snapshot()).toEqual(before);
}

/**
 * The first request has written everything when the second arrives, and is saved before that goes
 * on. Answers with what both were told.
 */
export async function oneAfterAnother(
  h: Harness,
  first: () => Promise<AdminReply>,
  second: () => Promise<AdminReply>,
) {
  const open = await closeGate(h, 'catalog_audit_log');
  const one = first();
  await waitingOr(h, 1, open);
  const two = second();
  await waitingOr(h, 2, open);
  await open();
  return [refusalOf(await one), refusalOf(await two)];
}
