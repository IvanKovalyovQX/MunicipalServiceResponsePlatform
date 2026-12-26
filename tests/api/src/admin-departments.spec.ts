import { randomBytes } from 'node:crypto';
import type {
  AdminCategory,
  AdminDepartment,
  StaffAccount,
  StaffComplaintUnits,
  Unit,
} from '@msrp/contracts';
import { photo } from 'media-service/test-files';
import { categoryIn, photoInCity, submitted } from './fixtures/complaints.ts';
import { ownPage, reopened, resolved } from './fixtures/moderation.ts';
import { ownCity, showDistrict, unitCount, type OwnCity } from './fixtures/own-city.ts';
import {
  listAll,
  newAddress,
  pendingRequest,
  requestAccess,
  rootVisitor,
  unitsOf,
} from './fixtures/people.ts';
import {
  authors,
  card,
  done,
  evidence,
  member,
  note,
  send as act,
  versionOf,
  type Member,
} from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';
import { expectSchema } from './openapi.ts';

let city: OwnCity;
let admin: Visitor;
let portalAdmin: Member;
/** The stack synchronises every second. */
const SOON = { timeout: 20_000 };

test.beforeAll(async () => {
  [city, admin] = await Promise.all([ownCity(), rootVisitor('adminPanel')]);
  await expect.poll(() => unitCount(city.id), SOON).toBe(10);
  portalAdmin = await member(admin, 'PORTAL_ADMIN', { cityId: city.id });
});
test.afterAll(() => city.close());

const [WEST, EAST] = [0, 1];
const districtId = (index: number) => city.places[index]?.districtId ?? '';
const departments = () => `/admin/cities/${city.id}/departments`;
async function departmentNamed(name: string): Promise<AdminDepartment> {
  const all = await listAll<AdminDepartment>(admin, departments());
  const found = all.find((it) => it.name.en === name);
  if (!found) throw new Error('No such department');
  return found;
}
/** By the beginning of the English name. Only units that are offered. */
async function offered(name: string, index: number): Promise<Unit | undefined> {
  const units = await unitsOf(city.id);
  return units.find((it) => it.districtId === districtId(index) && it.name.en.startsWith(name));
}
async function unitOf(name: string, index: number): Promise<Unit> {
  const unit = await offered(name, index);
  if (!unit) throw new Error('No such unit');
  return unit;
}
async function moveCategory(name: string, departmentId: string): Promise<void> {
  const path = `/admin/cities/${city.id}/categories`;
  const found = (await listAll<AdminCategory>(admin, path)).find((it) => it.name.en === name);
  if (!found) throw new Error('No such category');
  const { id, ...content } = found;
  await admin.call('PUT', `/admin/categories/${id}`, { ...content, departmentId }, 200);
}
async function report(author: Visitor, category: string, index: number): Promise<string> {
  const mediaIds = [await photoInCity(author, city.id, await photo('png', 80, 60))];
  const objectId = city.places[index]?.objectId ?? '';
  const categoryId = await categoryIn(author, city.id, category);
  return (await submitted(author, { categoryId, mediaIds, objectId })).id;
}
const UNITS_REFUSED = { code: 'VALIDATION_FAILED', errors: [{ field: 'unitIds' }] };

test('stage1-admin-departments AC-03 ADM-06: a new department is staffed at once and gets complaints when a category uses it', async () => {
  test.setTimeout(120_000);
  await showDistrict(districtId(EAST), false);
  await expect.poll(() => unitCount(city.id), SOON).toBe(5);
  const mark = randomBytes(4).toString('hex');
  const name = { uk: `Служба ${mark}`, en: `Service ${mark}` };
  const added = await admin.post(departments(), { name }, 201);
  const green: AdminDepartment = expectSchema('AdminDepartment', await added.json());
  // Neither of these waits for the synchronisation.
  const west = await unitOf(name.en, WEST);
  expect(await offered(name.en, EAST)).toBeUndefined();
  const executor = await member(portalAdmin.visitor, 'EXECUTOR', {
    cityId: city.id,
    units: [west],
  });

  await showDistrict(districtId(EAST), true);
  await expect.poll(() => unitCount(city.id), SOON).toBe(12);
  const east = await unitOf(name.en, EAST);
  await moveCategory('Plumbing problems', green.id);
  const [author] = await authors(1);
  if (!author) throw new Error('No resident');
  const w1 = await report(author, 'Plumbing problems', WEST);
  const w2 = await report(author, 'Plumbing problems', EAST);
  expect((await card(executor, w1)).unit).toMatchObject({ id: west.id, active: true });
  expect((await card(portalAdmin, w2)).unit).toMatchObject({ id: east.id, active: true });
});

test('stage1-admin-departments AC-06 AC-08 ADM-06 LIF-08 LIF-09 STF-03: a new name is seen everywhere, and a closed department finishes its work', async () => {
  test.setTimeout(180_000);
  const { visitor: pa } = portalAdmin;
  const [west, east, repairWest, repairEast, road] = await Promise.all([
    unitOf('Road', WEST),
    unitOf('Road', EAST),
    unitOf('Repair', WEST),
    unitOf('Repair', EAST),
    departmentNamed('Road service'),
  ]);
  const [executor, other, [author]] = await Promise.all([
    member(admin, 'EXECUTOR', { cityId: city.id, units: [west] }),
    member(admin, 'EXECUTOR', { cityId: city.id, units: [repairEast] }),
    authors(1),
  ]);
  if (!author) throw new Error('No resident');
  const w1 = await report(author, 'Road surfacing', WEST);
  const w2 = await report(author, 'Road surfacing', WEST);
  const w3 = await report(author, 'Road surfacing', WEST);
  const w4 = await report(author, 'Road surfacing', EAST);
  await resolved(executor, w2);
  const repairWorks = await categoryIn(author, city.id, 'Repair works');
  await done(executor, w3, 'transfer', {
    ...{ categoryId: repairWorks, districtId: districtId(WEST), comment: note('Not ours') },
  });
  const email = newAddress('staff');
  await requestAccess({ role: 'EXECUTOR', cityId: city.id, email, unitIds: [west.id] });
  const request = await pendingRequest(pa, email);

  const accountOf = async ({ id }: Member) =>
    (await listAll<StaffAccount>(pa, '/staff/accounts')).find((it) => it.id === id);
  const filterUnit = async () => {
    const { items } = await pa.json<StaffComplaintUnits>(pa.get('/staff/complaints/units', 200));
    return items.find(({ id }) => id === west.id);
  };
  const name = { uk: 'Служба доріг', en: 'Highways service' };
  const path = `/admin/departments/${road.id}`;
  const renamed = await admin.call('PUT', path, { version: road.version, name }, 200);
  const { version }: AdminDepartment = expectSchema('AdminDepartment', await renamed.json());
  const called = { id: west.id, name: { en: 'Highways service, District 1' } };
  for (const id of [w1, w2]) {
    const { unit, category } = await card(executor, id);
    expect(unit).toMatchObject(called);
    expect(category.name.en).toBe('Road surfacing');
  }
  const history = (await card(portalAdmin, w3)).log.find(({ action }) => action === 'transfer');
  expect(history?.unit?.from).toMatchObject(called);
  expect(await filterUnit()).toMatchObject({ ...called, active: true });
  expect((await accountOf(executor))?.units).toMatchObject([called]);
  expect(await offered('Highways', WEST)).toMatchObject(called);

  await moveCategory('Road surfacing', (await departmentNamed('Repair service')).id);
  await admin.call('DELETE', `${path}?version=${version}`, undefined, 204);
  // Nothing below waits: the department is closed at once.
  const all = await listAll<AdminDepartment>(admin, departments());
  expect(all.map(({ id }) => id)).not.toContain(road.id);
  expect([await offered('Highways', WEST), await offered('Highways', EAST)]).toEqual([
    ...[undefined, undefined],
  ]);

  const guest = await Visitor.open('servicePortal');
  const wish = { ...{ name: 'Petro Koval', email: newAddress('staff') }, cityId: city.id };
  const asked = { ...wish, role: 'EXECUTOR', locale: 'uk', unitIds: [west.id] };
  const roleOf = ({ id }: Member, unitIds: string[], status: number) =>
    pa.call('PUT', `/staff/accounts/${id}/role`, { role: 'EXECUTOR', unitIds }, status);
  for (const refused of [
    await guest.post('/staff/access-requests', asked, 400),
    await pa.post(`/staff/access-requests/${request.id}/decision`, { decision: 'APPROVE' }, 400),
    await roleOf(other, [repairEast.id, west.id], 400),
    await roleOf(other, [repairEast.id, east.id], 400),
  ]) {
    expect(await refused.json()).toMatchObject(UNITS_REFUSED);
  }
  expect((await pendingRequest(pa, email)).units).toMatchObject([
    { id: west.id, state: 'INACTIVE' },
  ]);
  await roleOf(executor, [west.id], 200);
  expect((await accountOf(executor))?.units).toMatchObject([{ ...called, state: 'INACTIVE' }]);

  await done(executor, w1, 'take');
  await done(executor, w1, 'close', { evidenceMediaIds: [await evidence(executor)] });
  await reopened(author, w2);
  for (const [id, status] of [
    [w1, 'CLOSED'],
    [w2, 'OPEN'],
  ] as const) {
    expect(await card(executor, id)).toMatchObject({ status, unit: { ...called, active: false } });
  }
  expect(await filterUnit()).toMatchObject({ ...called, active: false });
  expect((await ownPage(author, w1)).category.name.en).toBe('Road surfacing');

  const w5 = await report(author, 'Road surfacing', WEST);
  expect((await card(portalAdmin, w5)).unit).toMatchObject({ id: repairWest.id, active: true });

  expect((await card(portalAdmin, w4)).unit).toMatchObject({ id: east.id, active: false });
  const sameCategory = await categoryIn(author, city.id, 'Road surfacing');
  const into = { districtId: districtId(EAST), comment: note('For the repair service') };
  const same = { ...into, categoryId: sameCategory, version: await versionOf(w4) };
  const refused = await act(portalAdmin, w4, 'transfer', same);
  expect(refused.status()).toBe(400);
  expect(await refused.json()).toMatchObject({ errors: [{ field: 'categoryId' }] });
  await done(portalAdmin, w4, 'transfer', { ...into, categoryId: repairWorks });
  expect((await card(portalAdmin, w4)).unit).toMatchObject({ id: repairEast.id, active: true });
});
