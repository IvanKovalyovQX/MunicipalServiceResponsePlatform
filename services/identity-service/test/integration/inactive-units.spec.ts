import type { StaffAccountPage, StaffUnit } from '@msrp/contracts';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import {
  CITY_A,
  CITY_B,
  Harness,
  newAddress,
  unitOf,
  type Browser,
  type TestStaff,
} from './harness.ts';

const ELECTRICAL_W = unitOf(CITY_A, 2);
const PLUMBING_W = unitOf(CITY_A, 1);
const ROAD_W = unitOf(CITY_A, 3);
const ROAD_E = unitOf(CITY_A, 8);
const EAST = CITY_A.units.slice(5).map(({ id }) => id);
const inactive = (unit: StaffUnit): StaffUnit => ({ ...unit, state: 'INACTIVE' });

let h: Harness;
let portalAdmin: Browser;
let platformAdmin: Browser;
let executor: TestStaff;
beforeAll(async () => {
  h = await Harness.create();
  portalAdmin = await h.signedIn(await h.staff('PORTAL_ADMIN'));
  platformAdmin = await h.signedIn(await h.staff('PLATFORM_ADMIN'));
});
beforeEach(async () => {
  h.catalog.reset();
  executor = await h.staff('EXECUTOR', CITY_A, { unitIds: [ELECTRICAL_W.id, ROAD_E.id] });
});
afterAll(() => h.close());

const hideEast = () => EAST.forEach((id) => h.catalog.inactive.add(id));
const unitsOf = async ({ id }: TestStaff) => {
  const rows = await h.rows<{ unit_id: string | null }>(
    `SELECT unit_id FROM staff_role WHERE staff_id = '${id}'`,
  );
  return rows.map(({ unit_id }) => unit_id).sort();
};
const sorted = (...units: StaffUnit[]) => units.map(({ id }) => id).sort();
const save = (person: TestStaff, body: object, admin = portalAdmin) =>
  admin.call('PUT', `/staff/accounts/${person.id}/role`, body);
const executorOf = (...units: StaffUnit[]) => ({
  role: 'EXECUTOR',
  unitIds: units.map(({ id }) => id),
});
const REFUSED = {
  status: 400,
  body: { code: 'VALIDATION_FAILED', errors: [{ field: 'unitIds', reason: 'INVALID' }] },
};
const account = async ({ id }: TestStaff, admin = portalAdmin) => {
  const { body } = await admin.get('/staff/accounts?limit=100', 200);
  return (body as unknown as StaffAccountPage).items.find((item) => item.id === id);
};
const written = () =>
  h.rows(`SELECT (SELECT count(*) FROM staff_audit_log) AS audit, (SELECT count(*) FROM staff) AS staff,
    (SELECT count(*) FROM access_request) AS requests,
    (SELECT count(*) FROM access_request WHERE status = 'PENDING') AS pending,
    (SELECT string_agg(r::text, ',' ORDER BY r::text) FROM staff_role r) AS roles`);
async function request(...units: StaffUnit[]) {
  const email = newAddress('petro');
  const body = {
    name: 'Petro',
    email,
    cityId: CITY_A.city.id,
    locale: 'uk',
    ...executorOf(...units),
  };
  await h.browser().post('/staff/access-requests', body, 202);
  return h.pendingRequest(portalAdmin, email);
}

test('AC-18 D-02 ROLE-03: a unit that becomes inactive is shown, and the session goes on', async () => {
  const session = await h.signedIn(executor);
  const before = await unitsOf(executor);
  hideEast();
  const units = [ELECTRICAL_W, inactive(ROAD_E)];
  expect((await session.get('/staff/me', 200)).body.units).toEqual(units);
  expect((await account(executor))?.units).toEqual(units);
  expect(await unitsOf(executor)).toEqual(before);
});

test('AC-19 STF-03: a new unit is added next to the inactive one', async () => {
  hideEast();
  const saved = await save(executor, executorOf(ELECTRICAL_W, ROAD_E, PLUMBING_W));
  expect(saved.status).toBe(200);
  expect(saved.body.units).toEqual([PLUMBING_W, ELECTRICAL_W, inactive(ROAD_E)]);
  expect(await unitsOf(executor)).toEqual(sorted(ELECTRICAL_W, ROAD_E, PLUMBING_W));
});

test('AC-20 DF-11: an unchanged save keeps it, and once removed it is gone', async () => {
  hideEast();
  expect((await save(executor, executorOf(ELECTRICAL_W, ROAD_E))).status).toBe(200);
  expect((await save(executor, { role: 'EXECUTOR' })).status).toBe(200);
  expect(await unitsOf(executor)).toEqual(sorted(ELECTRICAL_W, ROAD_E));
  expect((await save(executor, executorOf(ELECTRICAL_W))).status).toBe(200);
  expect(await save(executor, executorOf(ELECTRICAL_W, ROAD_E))).toMatchObject(REFUSED);
  expect(await unitsOf(executor)).toEqual(sorted(ELECTRICAL_W));
});

test('AC-21 STF-01 ROLE-02: nobody gets an inactive unit anew', async () => {
  const pending = await request(ELECTRICAL_W);
  const other = await h.staff('EXECUTOR', CITY_A, { unitIds: [PLUMBING_W.id] });
  hideEast();
  const before = await written();
  const form = { name: 'P', email: newAddress(), cityId: CITY_A.city.id, locale: 'uk' };
  const path = `/staff/access-requests/${pending.id}/decision`;
  for (const reply of [
    await h.browser().post('/staff/access-requests', { ...form, ...executorOf(ROAD_E) }),
    await save(other, executorOf(PLUMBING_W, ROAD_E)),
    await portalAdmin.post(path, { decision: 'APPROVE', unitIds: [ROAD_E.id] }),
  ]) {
    expect(reply).toMatchObject(REFUSED);
  }
  expect(await written()).toEqual(before);
});

test('AC-22 STF-03: a request with an inactive unit is approved with another one', async () => {
  const { id, email } = await request(ROAD_E);
  hideEast();
  const shown = await h.pendingRequest(portalAdmin, email);
  expect(shown.units).toEqual([inactive(ROAD_E)]);
  const path = `/staff/access-requests/${id}/decision`;
  expect(await portalAdmin.post(path, { decision: 'APPROVE' })).toMatchObject(REFUSED);
  expect((await h.pendingRequest(portalAdmin, email)).status).toBe('PENDING');
  await portalAdmin.post(path, { decision: 'APPROVE', unitIds: [ROAD_W.id] }, 200);
  const rows = await h.rows(
    `SELECT r.unit_id FROM staff_role r JOIN staff s ON s.id = r.staff_id WHERE s.email = '${email}'`,
  );
  expect(rows).toEqual([{ unit_id: ROAD_W.id }]);
});

test('AC-23 DF-12 ROLE-02: only the same role in the same city keeps an inactive unit', async () => {
  hideEast();
  const before = await unitsOf(executor);
  const foreign = unitOf(CITY_B);
  const move = { ...executorOf(foreign, ROAD_E), cityId: CITY_B.city.id };
  expect(await save(executor, move, platformAdmin)).toMatchObject(REFUSED);
  const stay = { ...executorOf(foreign), cityId: CITY_A.city.id };
  expect(await save(executor, stay, platformAdmin)).toMatchObject(REFUSED);
  expect(await unitsOf(executor)).toEqual(before);
  expect((await save(executor, { role: 'CONTROLLER' })).status).toBe(200);
  expect(await unitsOf(executor)).toEqual([null]);
  expect(await save(executor, executorOf(ROAD_E))).toMatchObject(REFUSED);
});

test('AC-25 OI-02: a unit unknown to the catalog is kept and listed without a name', async () => {
  EAST.forEach((id) => h.catalog.unknown.add(id));
  const nameless = { id: ROAD_E.id, state: 'INACTIVE' };
  expect((await account(executor))?.units).toEqual([ELECTRICAL_W, nameless]);
  const saved = await save(executor, executorOf(ELECTRICAL_W, ROAD_E, PLUMBING_W));
  expect(saved.body.units).toEqual([PLUMBING_W, ELECTRICAL_W, nameless]);
  expect(await unitsOf(executor)).toEqual(sorted(ELECTRICAL_W, ROAD_E, PLUMBING_W));
});

test('AC-28 OI-03: in a disabled city staff can be blocked but not given a role', async () => {
  const person = await h.staff('EXECUTOR', CITY_B);
  CITY_B.units.forEach(({ id }) => h.catalog.inactive.add(id));
  h.state.disabledCityId = CITY_B.city.id;
  try {
    expect((await account(person, platformAdmin))?.units).toEqual([inactive(unitOf(CITY_B))]);
    const before = await unitsOf(person);
    expect(await save(person, { role: 'EXECUTOR' }, platformAdmin)).toMatchObject({
      status: 400,
      body: { errors: [{ field: 'cityId', reason: 'INVALID' }] },
    });
    expect(await unitsOf(person)).toEqual(before);
    await platformAdmin.post(`/staff/accounts/${person.id}/block`, {}, 200);
    await platformAdmin.post(`/staff/accounts/${person.id}/unblock`, {}, 200);
  } finally {
    h.state.disabledCityId = null;
  }
});
