import { randomUUID } from 'node:crypto';
import type { AdminDepartment, AdminUnit, ChangeOverdueThreshold } from '@msrp/contracts';
import {
  addDistrict,
  ownCity,
  showDistrict,
  unitCount,
  type OwnCity,
} from './fixtures/own-city.ts';
import { listAll, rootVisitor, signedInResident } from './fixtures/people.ts';
import { inCatalog, member } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';
import { expectSchema } from './openapi.ts';

const ROADS = 'Road service';
let admin: Visitor;
const cities: OwnCity[] = [];
/** City A of the criteria: two districts with five departments. */
async function newCity(): Promise<OwnCity> {
  const city = await ownCity();
  cities.push(city);
  await expect.poll(() => unitCount(city.id), { timeout: 20_000 }).toBe(10);
  return city;
}
let shared: OwnCity;
test.beforeAll(async () => {
  [admin, shared] = await Promise.all([rootVisitor('adminPanel'), newCity()]);
});
test.afterAll(() => Promise.all(cities.map((city) => city.close())));

const readPath = (cityId: string) => `/admin/cities/${cityId}/units`;
const units = (cityId: string) => listAll<AdminUnit>(admin, readPath(cityId));
const thresholds = async (cityId: string) =>
  new Map((await units(cityId)).map((unit) => [unit.id, unit.overdueThresholdPercent]));
const pathOf = (unitId: string) => `/admin/units/${unitId}/overdue-threshold`;
const send = (unitId: string, body: object, status: number, by = admin) =>
  by.call('PUT', pathOf(unitId), body, status);
async function change(unitId: string, wanted: ChangeOverdueThreshold): Promise<AdminUnit> {
  return expectSchema('AdminUnit', await (await send(unitId, wanted, 200)).json());
}
const from = (seenPercent: number, percent: number) => ({ seenPercent, percent });

async function departmentNamed(cityId: string, name: string): Promise<AdminDepartment> {
  const all = await listAll<AdminDepartment>(admin, `/admin/cities/${cityId}/departments`);
  const found = all.find((it) => it.name.en === name);
  if (!found) throw new Error('No such department');
  return found;
}
async function addSnow(cityId: string): Promise<AdminDepartment> {
  const name = { uk: 'Сніг', en: 'Snow' };
  const added = await admin.call('POST', `/admin/cities/${cityId}/departments`, { name }, 201);
  return (await added.json()) as AdminDepartment;
}
async function unitIn(city: OwnCity, name: string, index: number): Promise<AdminUnit> {
  const { id } = await departmentNamed(city.id, name);
  const found = (await units(city.id)).find(
    (it) => it.departmentId === id && it.districtId === city.places[index]?.districtId,
  );
  if (!found) throw new Error('No such unit');
  return found;
}
/** What the audit log says about the thresholds of a department, the oldest first. */
const recorded = async (departmentId: string) => {
  const { rows } = await inCatalog((catalog) =>
    catalog.query<{ old: { percent: number }; now: { percent: number }; unit: string }>(
      `SELECT old_value AS old, new_value AS now, new_value ->> 'unitId' AS unit
       FROM catalog_audit_log WHERE entity_type = 'DEPARTMENT' AND entity_id = $1
         AND action = 'threshold_changed' ORDER BY created_at, id`,
      [departmentId],
    ),
  );
  return rows.map(({ old, now, unit }) => [unit, old.percent, now.percent]);
};

test('stage2-overdue-threshold AC-01 (new units) ANL-04 ADM-08: every unit starts with 20%', async () => {
  test.setTimeout(60_000);
  const city = await newCity();
  const first = await units(city.id);
  expectSchema('AdminUnitPage', await (await admin.get(readPath(city.id), 200)).json());
  expect(first).toHaveLength(10);
  const nameOf = new Map(
    city.places.map(({ districtId }, index) => [
      districtId,
      { uk: `Район ${index + 1}`, en: `District ${index + 1}` },
    ]),
  );
  for (const unit of first) {
    expect(unit).toMatchObject({ overdueThresholdPercent: 20, districtActive: true });
    expect(unit.districtName).toEqual(nameOf.get(unit.districtId));
  }
  // So that the new ones cannot take a value from their neighbours.
  await change(first[0]?.id ?? '', from(20, 35));

  const snow = await addSnow(city.id);
  const third = await addDistrict(city.id, '3');
  await expect.poll(async () => (await units(city.id)).length, { timeout: 20_000 }).toBe(18);
  const added = (await units(city.id)).filter(
    (it) => it.departmentId === snow.id || it.districtId === third,
  );
  expect(added).toHaveLength(8);
  for (const unit of added) expect(unit.overdueThresholdPercent).toBe(20);
});

test('stage2-overdue-threshold AC-02 ANL-04 ADM-08 ADM-10: a change is for one unit only', async () => {
  const u = await unitIn(shared, ROADS, 0);
  const before = await thresholds(shared.id);
  expect([...before.values()]).toEqual(Array.from({ length: 10 }, () => 20));
  for (const [seen, percent] of [
    [20, 35],
    [35, 1],
    [1, 99],
  ] as const) {
    const wanted = { ...u, overdueThresholdPercent: percent };
    expect(await change(u.id, from(seen, percent))).toEqual(wanted);
    expect(await thresholds(shared.id)).toEqual(new Map(before).set(u.id, percent));
  }
  expect(await recorded(u.departmentId)).toEqual([
    ...[
      [u.id, 20, 35],
      [u.id, 35, 1],
      [u.id, 1, 99],
    ],
  ]);
  await change(u.id, from(99, 20));
});

test('stage2-overdue-threshold AC-03 ROLE-01 ROLE-02: only a platform admin reads and changes thresholds', async () => {
  test.setTimeout(60_000);
  const u = await unitIn(shared, ROADS, 0);
  const cityId = shared.id;
  const own = { id: u.id, districtId: u.districtId, name: { uk: 'Дорожня', en: ROADS } };
  const [guest, resident, executor, controller, portalAdmin] = await Promise.all([
    Visitor.open('adminPanel'),
    signedInResident(),
    member(admin, 'EXECUTOR', { cityId, units: [own] }),
    member(admin, 'CONTROLLER', { cityId }),
    member(admin, 'PORTAL_ADMIN', { cityId }),
  ]);
  const wanted = from(20, 35);
  for (const [visitor, status, code] of [
    [guest, 401, 'UNAUTHENTICATED'],
    [resident.visitor, 401, 'UNAUTHENTICATED'],
    [executor.visitor, 403, 'FORBIDDEN'],
    [controller.visitor, 403, 'FORBIDDEN'],
    [portalAdmin.visitor, 403, 'FORBIDDEN'],
  ] as const) {
    for (const answer of [
      await visitor.get(readPath(cityId), status),
      await send(u.id, wanted, status, visitor),
    ]) {
      expect(await answer.json()).toMatchObject({ code });
    }
  }
  const forged = await admin.call('PUT', pathOf(u.id), wanted, 403, { 'x-msrp-csrf': '' });
  expect(await forged.json()).toMatchObject({ code: 'CSRF_REJECTED' });
  expect((await thresholds(cityId)).get(u.id)).toBe(20);

  const open = (await (await guest.get(`/cities/${cityId}/units?limit=100`, 200)).json()) as {
    items: object[];
  };
  expect(open.items).toHaveLength(10);
  for (const unit of open.items) {
    expect(Object.keys(unit).toSorted()).toEqual(['districtId', 'id', 'name']);
  }
  // The same change by the right person.
  expect((await change(u.id, wanted)).overdueThresholdPercent).toBe(35);
  await change(u.id, from(35, 20));
});

test('stage2-overdue-threshold AC-04 ADM-08: a wrong value is named and changes nothing', async () => {
  const u = await unitIn(shared, ROADS, 0);
  const refused = async (body: object, errors?: object[], id = u.id) => {
    const problem = (await (await send(id, body, 400)).json()) as object;
    expect(problem, JSON.stringify(body)).toMatchObject({
      ...{ code: 'VALIDATION_FAILED', ...(errors && { errors }) },
    });
  };
  const error = (field: string, reason = 'INVALID') => [{ field, reason }];
  for (const percent of [0, 100, -1, 19.5, '25', null]) {
    await refused({ seenPercent: 20, percent }, error('percent'));
  }
  await refused({ seenPercent: 20 }, error('percent', 'REQUIRED'));
  for (const seenPercent of [0, 100, null]) {
    await refused({ seenPercent, percent: 25 }, error('seenPercent'));
  }
  await refused({ percent: 25 }, error('seenPercent', 'REQUIRED'));
  await refused({ ...from(20, 25), unitId: u.id });
  await refused(from(20, 25), undefined, 'abc');
  expect((await thresholds(shared.id)).get(u.id)).toBe(20);
});

test('stage2-overdue-threshold AC-05 ADM-08 ADM-10: a change that did not see the present value is refused', async () => {
  const [u, other] = [await unitIn(shared, ROADS, 0), await unitIn(shared, ROADS, 1)];
  const before = await recorded(u.departmentId);
  await change(u.id, from(20, 30));
  for (const stale of [from(20, 40), from(20, 30)]) {
    const answer = await send(u.id, stale, 409);
    expect(await answer.json()).toMatchObject({ code: 'VERSION_CONFLICT' });
  }
  expect((await change(u.id, from(30, 30))).overdueThresholdPercent).toBe(30);
  await change(other.id, from(20, 25));
  const now = await thresholds(shared.id);
  expect([now.get(u.id), now.get(other.id)]).toEqual([30, 25]);
  // Neither the refused changes nor the unchanged one.
  expect(await recorded(u.departmentId)).toEqual([
    ...before,
    ...[
      [u.id, 20, 30],
      [other.id, 20, 25],
    ],
  ]);

  // Two at once. They may or may not meet: this shows no more than that one of them wins.
  const { id } = await unitIn(shared, 'Repair service', 0);
  const both = await Promise.all([0, 1].map(() => admin.call('PUT', pathOf(id), from(20, 30))));
  expect(both.map((answer) => answer.status()).toSorted()).toEqual([200, 409]);
});

test('stage2-overdue-threshold AC-06 ANL-04 ADM-04 ADM-06: a value stays with its unit, whatever happens around it', async () => {
  test.setTimeout(90_000);
  const city = await newCity();
  const u = await unitIn(city, ROADS, 0);
  await change(u.id, from(20, 35));
  await addSnow(city.id);
  const old = await unitIn(city, 'Snow', 0);
  await change(old.id, from(20, 40));
  const now = async () => (await units(city.id)).find(({ id }) => id === u.id);
  const isShown = () => expect.poll(async () => (await now())?.districtActive, { timeout: 20_000 });

  await showDistrict(u.districtId, false);
  await isShown().toBe(false);
  expect(await change(u.id, from(35, 45))).toMatchObject({
    ...{ districtActive: false, overdueThresholdPercent: 45 },
  });
  await showDistrict(u.districtId, true);
  await isShown().toBe(true);
  expect((await now())?.overdueThresholdPercent).toBe(45);

  const roads = await departmentNamed(city.id, ROADS);
  const renamed = { name: { uk: 'Шляхи', en: 'Highways' }, version: roads.version };
  await admin.call('PUT', `/admin/departments/${roads.id}`, renamed, 200);
  expect((await now())?.overdueThresholdPercent).toBe(45);

  const snow = await departmentNamed(city.id, 'Snow');
  const path = `/admin/departments/${snow.id}?version=${snow.version}`;
  await admin.call('DELETE', path, undefined, 204);
  await addSnow(city.id);
  const after = await units(city.id);
  expect(after.filter(({ departmentId }) => departmentId === snow.id)).toEqual([]);
  const { id: newSnow } = await departmentNamed(city.id, 'Snow');
  const added = after.filter(({ departmentId }) => departmentId === newSnow);
  expect(added.map((unit) => unit.overdueThresholdPercent)).toEqual([20, 20]);
  for (const id of [old.id, randomUUID()]) {
    expect(await (await send(id, from(40, 50), 404)).json()).toMatchObject({ code: 'NOT_FOUND' });
  }

  await city.close();
  const status = async () => (await admin.get(readPath(city.id))).status();
  await expect.poll(status, { timeout: 20_000 }).toBe(404);
  const gone = await send(u.id, from(45, 50), 404);
  expect(await gone.json()).toMatchObject({ code: 'NOT_FOUND' });
});
