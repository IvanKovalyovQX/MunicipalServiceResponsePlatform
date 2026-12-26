import type { Actor } from '@msrp/service-kit';
import { afterEach, beforeEach, expect, test } from 'vitest';
import {
  Admin,
  ago,
  expectRefused,
  logged,
  refusalOf,
  routesOf,
  staffActor,
  text,
  unitsIn,
  type CallOptions,
} from './admin-support.ts';
import { A, cities, EAST, Harness, north, TOKENS, WEST, west, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
let pl: Admin;
beforeEach(async () => {
  h = await Harness.create();
  service = await h.instance();
  await h.sync(service);
  pl = new Admin(h, service.url);
});
afterEach(() => h.close());

const UNKNOWN = 'aaaaaaaa-0000-4000-8000-00000000dead';
const FOREIGN = 'bbbbbbbb-0000-4000-8000-0000000000b1';
const GONE = [404, 'NOT_FOUND'];
const STALE = [409, 'VERSION_CONFLICT'];
const wrong = (...errors: string[]) => [400, 'VALIDATION_FAILED', ...errors];
const unitOf = async (department: string, place = 'West District') =>
  (await unitsIn(h, await pl.department(department)))[place] ?? '';
const withNorth = async () => {
  const [first, ...others] = cities();
  if (!first) throw new Error('No city');
  h.geo.cities = [{ ...first, districts: [...first.districts, north()] }, ...others];
  expect((await h.sync(service)).outcome).toBe('APPLIED');
};
const hideEast = async () => {
  h.geo.cities = [{ id: A, districts: [west()] }, ...cities().slice(1)];
  await h.sync(service);
};

const staffOf = (role: 'EXECUTOR' | 'CONTROLLER' | 'PORTAL_ADMIN') =>
  staffActor({ role, cityId: A });
const resident: Actor = {
  ...{ type: 'RESIDENT' as const, accountId: A, emailConfirmed: true, sessionId: A },
  sessionStartedAt: '2026-12-26T00:00:00.000Z',
};
const SIGN_IN = [401, 'UNAUTHENTICATED'];
const NOT_ALLOWED = [403, 'FORBIDDEN'];
const callers: [string, CallOptions, unknown[]][] = [
  ['nobody', { actor: null }, SIGN_IN],
  ['a resident', { actor: resident }, SIGN_IN],
  ['an executor', { actor: staffOf('EXECUTOR') }, NOT_ALLOWED],
  ['a controller', { actor: staffOf('CONTROLLER') }, NOT_ALLOWED],
  ['a portal admin', { actor: staffOf('PORTAL_ADMIN') }, NOT_ALLOWED],
  ['an admin with an assertion for another service', { audience: 'complaint-service' }, SIGN_IN],
  ['an admin without a service credential', { token: null }, SIGN_IN],
  ['an admin through identity-service', { token: TOKENS.identity }, SIGN_IN],
];
test('stage1-admin-routes AC-01 ROLE-02: only a platform admin reads and changes routes', async () => {
  const { id } = await pl.see('Road surfacing');
  const change = {
    seenUnitId: await unitOf('Road service'),
    unitId: await unitOf('Repair service'),
  };
  const requests: [string, string, unknown?][] = [
    ['GET', `/cities/${A}/routing-rules`],
    ['GET', `/cities/${A}/units`],
    ['PUT', `/categories/${id}/routing-rules/${WEST}`, change],
  ];
  const before = await h.snapshot();
  for (const [who, options, refusal] of callers) {
    for (const [method, path, body] of requests) {
      const reply = await pl.call(method, path, body, options);
      expect(refusalOf(reply), `${who}: ${method} ${path}`).toEqual(refusal);
    }
  }
  expect(await h.snapshot()).toEqual(before);
  for (const [method, path, body] of requests) {
    const reply = await pl.call(method, path, body);
    expect([reply.status, reply.cacheControl], path).toEqual([200, 'no-store']);
  }
  expect((await pl.seeRoute(id, WEST)).unit?.id).toBe(change.unitId);
});

test('stage1-admin-routes AC-08 D-01 D-07 D-18: what is refused, in the order of the checks', async () => {
  const { id } = await pl.see('Road surfacing');
  const seenUnitId = await unitOf('Road service');
  const repair = await unitOf('Repair service');
  const green = await pl.addedDepartment();
  const closed = await unitOf('Green spaces service');
  expect((await pl.deleteDepartment(green.id, 1)).status).toBe(204);
  const [other] = await h.rows<{ id: string }>('SELECT id FROM unit WHERE district_id = $1', [
    FOREIGN,
  ]);
  const put = (body: unknown, district = WEST, category = id) =>
    expectRefused.bind(null, h, () => pl.putRoute(category, district, body));
  const wanted = (unitId: unknown) => ({ seenUnitId, unitId });
  const INVALID = wrong('unitId INVALID');
  for (const unitId of [
    await unitOf('Repair service', 'East District'),
    ...[other?.id, UNKNOWN, closed, 'abc', 7],
  ]) {
    await put(wanted(unitId))(INVALID);
  }
  await put({ seenUnitId })(wrong('unitId REQUIRED'));
  await put({ unitId: repair })(wrong('seenUnitId REQUIRED'));
  await put({})(wrong('seenUnitId REQUIRED', 'unitId REQUIRED'));
  await put({ ...wanted(repair), version: 1 })(wrong());
  await put(wanted(repair), FOREIGN)(GONE);
  await put(wanted(repair), UNKNOWN)(GONE);
  await put(wanted(repair), WEST, UNKNOWN)(GONE);

  // Stale is said first, for a refused unit and also for the present one.
  await put({ seenUnitId: repair, unitId: closed })(STALE);
  await put({ seenUnitId: repair, unitId: seenUnitId })(STALE);
  await put({ seenUnitId: null, unitId: repair })(STALE);
  await put({ seenUnitId: null, unitId: null })(STALE);

  h.geo.cities = cities().slice(1);
  await h.sync(service);
  await put(wanted(repair))(GONE);
});

test('stage1-admin-routes AC-08 spec 4.2: the same unit is accepted and changes nothing, also a closed one', async () => {
  const { id } = await pl.see('Road surfacing');
  const green = await pl.addedDepartment();
  const closed = await unitOf('Green spaces service');
  expect((await pl.deleteDepartment(green.id, 1)).status).toBe(204);
  await h.rows('UPDATE routing_rule SET unit_id = $1 WHERE category_id = $2 AND district_id = $3', [
    ...[closed, id, WEST],
  ]);
  const before = await h.snapshot();
  const reply = await pl.putRoute(id, WEST, { seenUnitId: closed, unitId: closed });
  expect(reply.status).toBe(200);
  expect(reply.body).toMatchObject({ unit: { id: closed, active: false } });
  expect(await h.snapshot()).toEqual(before);
});

test('stage1-admin-routes AC-04 D-02 D-06: a removed route does not come back by itself', async () => {
  const roads = await pl.see('Road surfacing');
  expect(await pl.routed(roads.id, WEST, null)).toMatchObject({
    ...{ district: { id: WEST, active: true }, unit: null },
  });
  expect((await service.rules(roads.id, WEST)).body.unitId).toBeNull();
  await withNorth();
  const disabled = await pl.changed(await pl.see('Road surfacing'), { enabled: false });
  await pl.changed(disabled, { enabled: true });
  await pl.addedDepartment();
  await h.sync(service);
  expect(await routesOf(h, roads.id)).toEqual({
    'East District': 'Road service, East District',
    'North District': 'Road service, North District',
  });
  // Until it is set again.
  const road = await unitOf('Road service');
  expect((await pl.routed(roads.id, WEST, road)).unit).toMatchObject({ id: road, active: true });
  expect((await service.rules(roads.id, WEST)).body.unitId).toBe(road);
});

test('stage1-admin-routes AC-06 D-07: hidden districts and disabled categories can be changed', async () => {
  const roads = await pl.see('Road surfacing');
  const light = await pl.changed(await pl.see('Electrical problems'), { enabled: false });
  const repair = await unitOf('Repair service', 'East District');
  await hideEast();
  expect((await pl.routed(roads.id, EAST, repair)).unit).toMatchObject({
    ...{ id: repair, active: false },
  });
  await pl.routed(light.id, WEST, null);
  h.geo.cities = cities();
  await h.sync(service);
  expect((await service.rules(roads.id, EAST)).body.unitId).toBe(repair);
  await pl.changed(light, { enabled: true });
  expect((await service.rules(light.id, WEST)).body).toMatchObject({
    ...{ category: { enabled: true }, unitId: null },
  });
});

test('stage1-admin-routes AC-07 D-03: a new main department takes only the routes to the old one', async () => {
  await withNorth();
  const roads = await pl.see('Road surfacing');
  await pl.routed(roads.id, WEST, await unitOf('Repair service'));
  await pl.routed(roads.id, EAST, null);
  await pl.changed(roads, { departmentId: await pl.department('Electrical service') });
  expect(await routesOf(h, roads.id)).toEqual({
    'North District': 'Electrical service, North District',
    'West District': 'Repair service, West District',
  });
});

test('stage1-admin-routes AC-09 D-07 D-19: every route to a department blocks its deletion until it is changed', async () => {
  const green = await pl.addedDepartment();
  const roads = await pl.see('Road surfacing');
  const light = await pl.changed(await pl.see('Electrical problems'), { enabled: false });
  await hideEast();
  await pl.routed(roads.id, WEST, await unitOf('Green spaces service'));
  await pl.routed(light.id, EAST, await unitOf('Green spaces service', 'East District'));
  const remove = () => pl.deleteDepartment(green.id, 1);
  const USED = [409, 'CONFLICT', 'routes INVALID'];
  await expectRefused(h, remove, USED);
  await pl.routed(roads.id, WEST, await unitOf('Road service'));
  await expectRefused(h, remove, USED);
  await pl.routed(light.id, EAST, null);
  expect((await remove()).status).toBe(204);
});

test('stage1-admin-routes AC-10 AC-11 ADM-10 D-12: one record for each change, and the category keeps its version', async () => {
  const roads = await pl.see('Road surfacing');
  const [road, repair] = [await unitOf('Road service'), await unitOf('Repair service')];
  const east = await unitOf('Repair service', 'East District');
  const steps = [
    [road, repair, 200],
    [repair, repair, 200],
    [repair, east, 400],
    [repair, null, 200],
    [null, null, 200],
    [null, road, 200],
  ] as const;
  const times = steps.map((_, index) => ago(10_000 - index * 1_000));
  for (const [index, [seenUnitId, unitId, status]] of steps.entries()) {
    h.clock.set(times[index] ?? null);
    expect((await pl.putRoute(roads.id, WEST, { seenUnitId, unitId })).status).toBe(status);
  }
  h.clock.set(null);
  const record = (index: number) => ({
    ...{ id: expect.any(String) as string, actor_id: pl.actor.accountId, city_id: A },
    ...{ entity_type: 'CATEGORY', entity_id: roads.id, action: 'routed' },
    old_value: { districtId: WEST, unitId: steps[index]?.[0] },
    new_value: { districtId: WEST, unitId: steps[index]?.[1] },
    created_at: times[index],
  });
  expect(await h.rows('SELECT * FROM catalog_audit_log ORDER BY created_at')).toEqual([
    ...[record(0), record(3), record(5)],
  ]);
  for (const statement of [
    `UPDATE catalog_audit_log SET action = 'x' WHERE action = 'routed'`,
    `DELETE FROM catalog_audit_log WHERE action = 'routed'`,
    'TRUNCATE catalog_audit_log',
  ]) {
    await expect(h.rows(statement), statement).rejects.toThrow('append-only');
  }
  // A category form that was opened before can still be saved, and a rename refuses no route.
  expect((await pl.see('Road surfacing')).version).toBe(roads.version);
  await pl.changed(roads, { name: text('Дороги', 'Roads') });
  const later = { seenUnitId: road, unitId: repair };
  expect((await pl.putRoute(roads.id, WEST, later)).status).toBe(200);
});

test('stage1-admin-routes AC-11 invariant 7: without its record no route changes', async () => {
  const roads = await pl.see('Road surfacing');
  const light = await pl.see('Electrical problems');
  const [road, repair] = [await unitOf('Road service'), await unitOf('Repair service')];
  await pl.routed(light.id, WEST, null);
  await h.rows(`CREATE FUNCTION fail() RETURNS trigger LANGUAGE plpgsql AS
    $$ BEGIN RAISE EXCEPTION 'no record'; END $$`);
  await h.rows(`CREATE TRIGGER fail BEFORE INSERT ON catalog_audit_log
    FOR EACH ROW EXECUTE FUNCTION fail()`);
  const sends = [
    () => pl.putRoute(light.id, WEST, { seenUnitId: null, unitId: repair }),
    () => pl.putRoute(roads.id, WEST, { seenUnitId: road, unitId: repair }),
    async () => {
      const unitId = (await pl.seeRoute(roads.id, EAST)).unit?.id;
      return pl.putRoute(roads.id, EAST, { seenUnitId: unitId, unitId: null });
    },
  ];
  for (const send of sends) {
    await logged(() => expectRefused(h, send, [503, 'SERVICE_UNAVAILABLE']));
  }
  await h.rows('DROP TRIGGER fail ON catalog_audit_log');
  for (const send of sends) expect((await send()).status).toBe(200);
});
