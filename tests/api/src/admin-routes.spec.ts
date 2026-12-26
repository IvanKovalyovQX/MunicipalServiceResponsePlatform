import type {
  AdminCategoryRouting,
  AdminDepartment,
  AdminRoutingRule,
  AdminUnit,
} from '@msrp/contracts';
import { photo } from 'media-service/test-files';
import { categoryIn, photoInCity, submitted } from './fixtures/complaints.ts';
import { reopened, resolved } from './fixtures/moderation.ts';
import { ownCity, unitCount, type OwnCity } from './fixtures/own-city.ts';
import { listAll, rootVisitor, unitsOf } from './fixtures/people.ts';
import {
  authors,
  card,
  done,
  member,
  note,
  send,
  stored,
  versionOf,
  type Member,
} from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import type { Visitor } from './fixtures/visitor.ts';
import { expectSchema } from './openapi.ts';

let city: OwnCity;
let admin: Visitor;
let portalAdmin: Member;

test.beforeAll(async () => {
  [city, admin] = await Promise.all([ownCity(), rootVisitor('adminPanel')]);
  await expect.poll(() => unitCount(city.id), { timeout: 20_000 }).toBe(10);
  portalAdmin = await member(admin, 'PORTAL_ADMIN', { cityId: city.id });
});
test.afterAll(() => city.close());

const [WEST, EAST] = [0, 1];
const ROADS = 'Road surfacing';
const districtId = (index: number) => city.places[index]?.districtId ?? '';
const inCity = (name: string) => `/admin/cities/${city.id}/${name}`;
async function categoryNamed(name: string): Promise<AdminCategoryRouting> {
  const all = await listAll<AdminCategoryRouting>(admin, inCity('routing-rules'));
  const found = all.find((it) => it.name.en === name);
  if (!found) throw new Error('No such category');
  return found;
}
/** As the panel offers it, by the name of its department. */
async function unitOf(name: string, index: number): Promise<string> {
  const departments = await listAll<AdminDepartment>(admin, inCity('departments'));
  const department = departments.find((it) => it.name.en === name);
  const units = await listAll<AdminUnit>(admin, inCity('units'));
  const found = units.find(
    (it) => it.departmentId === department?.id && it.districtId === districtId(index),
  );
  if (!found) throw new Error('No such unit');
  return found.id;
}
/** Changes a route of "Road surfacing" with what the page shows now. */
async function setRoute(index: number, unitId: string | null): Promise<AdminRoutingRule> {
  const { id, rules } = await categoryNamed(ROADS);
  const rule = rules.find(({ district }) => district.id === districtId(index));
  const path = `/admin/categories/${id}/routing-rules/${districtId(index)}`;
  const change = { seenUnitId: rule?.unit?.id ?? null, unitId };
  return expectSchema(
    'AdminRoutingRule',
    await (await admin.call('PUT', path, change, 200)).json(),
  );
}
async function report(author: Visitor, category: string, index: number): Promise<string> {
  const mediaIds = [await photoInCity(author, city.id, await photo('png', 80, 60))];
  const objectId = city.places[index]?.objectId ?? '';
  const categoryId = await categoryIn(author, city.id, category);
  return (await submitted(author, { categoryId, mediaIds, objectId })).id;
}
const intoRoads = async (index: number) => ({
  categoryId: (await categoryNamed(ROADS)).id,
  ...{ districtId: districtId(index), comment: note('For the road service') },
});
async function unrouted(): Promise<string[]> {
  const answer = await portalAdmin.visitor.get('/staff/complaints?unrouted=true&limit=100', 200);
  return expectSchema('StaffComplaintPage', await answer.json()).items.map(({ id }) => id);
}
const unitOn = async (id: string) => (await card(portalAdmin, id)).unit?.id ?? null;
async function twoAuthors(): Promise<[Visitor, Visitor]> {
  const [r1, r2] = await authors(2);
  if (!r1 || !r2) throw new Error('No residents');
  return [r1, r2];
}

test('stage1-admin-routes AC-01 AC-02 ADM-06: the platform admin reads and keeps a route, and there is no public address', async () => {
  const { id, rules } = await categoryNamed(ROADS);
  const [rule] = rules;
  const routes = await admin.get(inCity('routing-rules'), 200);
  expectSchema('AdminCategoryRoutingPage', await routes.json());
  expectSchema('AdminUnitPage', await (await admin.get(inCity('units'), 200)).json());
  const path = `/admin/categories/${id}/routing-rules/${rule?.district.id}`;
  const same = { seenUnitId: rule?.unit?.id, unitId: rule?.unit?.id };
  expect(await (await admin.call('PUT', path, same, 200)).json()).toEqual(rule);
  await admin.get(`/cities/${city.id}/routing-rules`, 404);
});

test('stage1-admin-routes AC-03 AC-05 LIF-01 LIF-08 LIF-09: a new route takes what comes after it, and only that', async () => {
  test.setTimeout(120_000);
  const [road, repair, roadEast] = [
    await unitOf('Road service', WEST),
    await unitOf('Repair service', WEST),
    await unitOf('Road service', EAST),
  ];
  const own = (await unitsOf(city.id)).filter(({ id }) => id === road);
  expect(own).toHaveLength(1);
  const [[r1, r2], executor] = await Promise.all([
    twoAuthors(),
    member(admin, 'EXECUTOR', { cityId: city.id, units: own }),
  ]);
  const w1 = await report(r1, ROADS, WEST);
  const w2 = await report(r1, ROADS, WEST);
  const x = await report(r1, 'Repair works', WEST);
  await resolved(executor, w2);

  // Nothing below waits for the change.
  expect((await setRoute(WEST, repair)).unit).toMatchObject({ id: repair, active: true });
  const n = await report(r2, ROADS, WEST);
  const m = await report(r2, ROADS, EAST);
  await done(portalAdmin, x, 'transfer', await intoRoads(WEST));
  await reopened(r1, w2);
  expect([await unitOn(n), await unitOn(m), await unitOn(x)]).toEqual([repair, roadEast, repair]);
  expect((await card(portalAdmin, x)).category.name.en).toBe(ROADS);
  expect([await unitOn(w1), await unitOn(w2)]).toEqual([road, road]);
  expect(await card(executor, w2)).toMatchObject({ status: 'OPEN' });

  // AC-05: complaints that wait without a unit go on only when somebody sends them.
  expect((await setRoute(WEST, null)).unit).toBeNull();
  const waits = await report(r2, ROADS, WEST);
  expect(await unrouted()).toContain(waits);
  await setRoute(WEST, road);
  const after = await report(r1, ROADS, WEST);
  expect([await unitOn(after), await unitOn(waits)]).toEqual([road, null]);
  expect(await unrouted()).toContain(waits);
  await done(portalAdmin, waits, 'transfer', await intoRoads(WEST));
  expect(await unitOn(waits)).toBe(road);
  expect(await unrouted()).not.toContain(waits);
});

test('stage1-admin-routes AC-04 LIF-02: without a route a complaint waits, and transfers are refused', async () => {
  test.setTimeout(120_000);
  const road = await unitOf('Road service', WEST);
  await setRoute(WEST, road);
  const [r1, r2] = await twoAuthors();
  const w1 = await report(r1, ROADS, WEST);
  const x = await report(r1, 'Repair works', WEST);
  expect(await unitOn(w1)).toBe(road);
  await setRoute(WEST, null);
  const n = await report(r2, ROADS, WEST);
  expect(await unitOn(n)).toBeNull();
  expect(await unrouted()).toContain(n);
  for (const id of [x, n]) {
    const before = await stored(id);
    const wish = { ...(await intoRoads(WEST)), version: await versionOf(id) };
    const refused = await send(portalAdmin, id, 'transfer', wish, 409);
    expect(await refused.json()).toMatchObject({
      ...{ code: 'CONFLICT', errors: [{ field: 'districtId', reason: 'NO_DEPARTMENT' }] },
    });
    expect(await stored(id)).toEqual(before);
  }
  expect(await unitOn(w1)).toBe(road);
});
