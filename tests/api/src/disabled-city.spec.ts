import { randomUUID } from 'node:crypto';
import type {
  AccessRequest,
  AdminCategory,
  AdminCity,
  ChangeCity,
  City,
  StaffAccount,
  StaffComplaintPage,
  SubmitComplaint,
} from '@msrp/contracts';
import type { Cities } from '@msrp/contracts/internal';
import { photo } from 'media-service/test-files';
import { innerUrl, stackEnv } from '../stack/env.ts';
import {
  categoryIn,
  complaintRows,
  contentOf,
  photoInCity,
  query,
  send as submit,
  stateOf,
  submitted,
} from './fixtures/complaints.ts';
import { ownPage } from './fixtures/moderation.ts';
import {
  addDistrict,
  askAllCities,
  ownCity,
  showDistrict,
  unitCount,
  withoutMap,
  type OwnCity,
} from './fixtures/own-city.ts';
import {
  listAll,
  newAddress,
  pendingRequest,
  requestAccess,
  rootVisitor,
  signedInResident,
  unitsOf,
} from './fixtures/people.ts';
import { member, type Member } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';
import { expectSchema } from './openapi.ts';

/** stage3-disabled-city. D is disabled, O is not, and E is enabled but has no map. */
test.describe.configure({ mode: 'serial' });
const SOON = { timeout: 20_000 };
const LATER = { timeout: 120_000 };
const mark = randomUUID().slice(0, 8);
const NAME = { uk: `Бета ${mark}`, en: `Beta ${mark}` };
const KYIV = 'Europe/Kyiv';

let cities: Record<'D' | 'O' | 'E', OwnCity>;
let root: Visitor;
let admin: Visitor;
let author: Visitor;
let people: Record<'EX' | 'CT' | 'PA' | 'paO' | 'ctE', Member>;
let hidden: string;
let requester: AccessRequest;
let complaint: { id: string; createdAt: Date };
/** A complete one, made while the city still took complaints. */
let next: SubmitComplaint;

const seen = async (id: string) => {
  const found = (await listAll<AdminCity>(admin, '/admin/cities')).find((city) => city.id === id);
  if (!found) throw new Error('No such city');
  return found;
};
async function change(id: string, over: Partial<ChangeCity>): Promise<void> {
  const { version, name, timezone, enabled } = await seen(id);
  const body = { version, name, timezone, enabled, ...over };
  await admin.call('PUT', `/admin/cities/${id}`, body, 200);
}
const contentIn = async (city: OwnCity) =>
  contentOf(author, {
    objectId: city.places[0]?.objectId ?? '',
    categoryId: await categoryIn(author, city.id),
    mediaIds: [await photoInCity(author, city.id, await photo('png', 80, 60))],
  });

test.beforeAll(async () => {
  test.setTimeout(240_000);
  [root, admin] = await Promise.all([rootVisitor(), rootVisitor('adminPanel')]);
  const [D, O, E] = await Promise.all([ownCity(), ownCity(), ownCity()]);
  cities = { D, O, E };
  await Promise.all([D, O, E].map(({ id }) => expect.poll(() => unitCount(id), SOON).toBe(10)));

  // Everything below is done while D is enabled: the catalog does not read a disabled city.
  await change(D.id, { name: NAME });
  hidden = await addDistrict(D.id, 'Hidden');
  await expect.poll(() => unitCount(D.id), SOON).toBe(15);
  await showDistrict(hidden, false);
  await expect.poll(() => unitCount(D.id), SOON).toBe(10);
  const categories = await listAll<AdminCategory>(admin, `/admin/cities/${D.id}/categories`);
  const off = categories.find((it) => it.name.en === 'Electrical problems');
  if (!off) throw new Error('No such category');
  const { version, name, examples, departmentId } = off;
  const body = { version, name, examples, departmentId, enabled: false };
  await admin.call('PUT', `/admin/categories/${off.id}`, body, 200);

  const [unit] = await unitsOf(D.id);
  if (!unit) throw new Error('No unit');
  const [EX, CT, PA, paO, ctE, resident] = await Promise.all([
    member(root, 'EXECUTOR', { cityId: D.id, units: [unit] }),
    member(root, 'CONTROLLER', { cityId: D.id }),
    member(root, 'PORTAL_ADMIN', { cityId: D.id }),
    member(root, 'PORTAL_ADMIN', { cityId: O.id }),
    member(root, 'CONTROLLER', { cityId: E.id }),
    signedInResident(),
  ]);
  people = { EX, CT, PA, paO, ctE };
  author = resident.visitor;
  requester = await pendingRequest(root, await requestAccess({ role: 'CONTROLLER', cityId: D.id }));
  const { id } = await submitted(author, await contentIn(D));
  const [row] = await complaintRows<{ created_at: Date }>(
    'SELECT created_at FROM complaint WHERE id = $1',
    [id],
  );
  if (!row) throw new Error('No complaint');
  complaint = { id, createdAt: row.created_at };
  next = await contentIn(D);
  await withoutMap(E.id);

  const guest = await Visitor.open();
  await guest.get(`/complaints/${id}`, 200);
  await change(D.id, { enabled: false });
});
test.afterAll(() => Promise.all(Object.values(cities).map(({ close }) => close())));

test('stage3-disabled-city AC-03 (the running services only) ADM-01 E-01 O-1 O-2: a disabled city keeps its name, and gets no role', async () => {
  const { D, O, E } = cities;
  const { EX, CT, ctE } = people;
  const accountOf = async (id: string) =>
    (await listAll<StaffAccount>(root, '/staff/accounts')).find((it) => it.id === id);
  const requestOf = async () =>
    (await listAll<AccessRequest>(root, '/staff/access-requests?status=PENDING')).find(
      (it) => it.id === requester.id,
    );
  const role = { role: 'CONTROLLER', cityId: D.id };
  // The refusals come first: they end what identity-service remembers of the city (O-2).
  const refusals = [
    await root.call('PUT', `/staff/accounts/${EX.id}/role`, role, 400),
    await root.post(
      `/staff/access-requests/${requester.id}/decision`,
      { decision: 'APPROVE', ...role },
      400,
    ),
  ];
  for (const refusal of refusals) {
    expect(await refusal.json()).toMatchObject({
      code: 'VALIDATION_FAILED',
      errors: [{ field: 'cityId', reason: 'INVALID' }],
    });
  }

  const city = { id: D.id, name: NAME, enabled: false, timezone: KYIV };
  const me = async ({ visitor }: Member) =>
    expectSchema('StaffMe', await (await visitor.get('/staff/me', 200)).json());
  for (let time = 0; time < 2; time++) {
    expect((await me(CT)).city).toEqual(city);
    expect(await accountOf(EX.id)).toMatchObject({ role: 'EXECUTOR', city });
    expect((await requestOf())?.city).toEqual(city);
    // What is remembered for the screens does not open a decision.
    await root.call('PUT', `/staff/accounts/${EX.id}/role`, role, 400);
  }
  expect((await me(ctE)).city).toMatchObject({ id: E.id, enabled: true });

  const answer = await askAllCities();
  expect(answer.status).toBe(200);
  const { items } = (await answer.json()) as Cities;
  const stateOfCity = (id: string) => items.find((it) => it.id === id);
  expect(stateOfCity(D.id)).toEqual({ ...city, published: false });
  expect(stateOfCity(O.id)).toMatchObject({ enabled: true, published: true });
  expect(stateOfCity(E.id)).toMatchObject({ enabled: true, published: false });
});

test('stage3-disabled-city AC-02 (the read only) E-02: the staff portal reads every city as a platform admin', async () => {
  const found = (await listAll<AdminCity>(root, '/admin/cities')).filter(({ id }) =>
    [cities.D.id, cities.O.id].includes(id),
  );
  expect(found.map(({ enabled }) => enabled).toSorted()).toEqual([false, true]);
  expect(found.find(({ id }) => id === cities.D.id)?.name).toEqual(NAME);
  for (const person of Object.values(people)) await person.visitor.get('/admin/cities', 403);
});

test('stage3-disabled-city AC-05 (the server only) ADM-01 E-03 O-4 O-5: the filters of a disabled city are complete, for its own staff only', async () => {
  const { D, O } = cities;
  const { EX, CT, PA, paO } = people;
  const path = '/staff/complaints/units';
  const read = async (visitor: Visitor, cityId = '') =>
    expectSchema(
      'StaffComplaintUnits',
      await (await visitor.get(path + (cityId && `?cityId=${cityId}`), 200)).json(),
    );
  const ofD = D.places.map(({ districtId }) => districtId).toSorted();
  for (const [visitor, cityId, count] of [
    [EX.visitor, '', 1],
    [CT.visitor, '', 10],
    [PA.visitor, '', 10],
    [root, D.id, 10],
  ] as const) {
    const { items, categories = [], districts = [] } = await read(visitor, cityId);
    expect(categories).toHaveLength(5);
    expect(categories.filter(({ enabled }) => !enabled).map(({ name }) => name.en)).toEqual([
      'Electrical problems',
    ]);
    expect(districts.map(({ id }) => id).toSorted()).toEqual(ofD);
    expect(districts.map(({ id }) => id)).not.toContain(hidden);
    expect(items.filter(({ districtId }) => ofD.includes(districtId))).toHaveLength(count);
  }

  const own = await read(paO.visitor);
  const ofO = O.places.map(({ districtId }) => districtId).toSorted();
  expect((own.districts ?? []).map(({ id }) => id).toSorted()).toEqual(ofO);
  expect((own.categories ?? []).every(({ enabled }) => enabled)).toBe(true);
  const refused = await paO.visitor.get(`${path}?cityId=${D.id}`, 400);
  expect(await refused.json()).toMatchObject({ code: 'VALIDATION_FAILED' });
  for (const visitor of [await Visitor.open('servicePortal'), author]) {
    expect(await (await visitor.get(path, 401)).json()).toMatchObject({ code: 'UNAUTHENTICATED' });
  }
});

test('stage3-disabled-city AC-NFR-01 (residents and the filters) ROLE-02 E-09: a disabled city stays closed for everybody else', async () => {
  const { D } = cities;
  const guest = await Visitor.open();
  const listed = (await listAll<City>(guest, '/cities')).map(({ id }) => id);
  expect(listed).toContain(cities.O.id);
  expect(listed).not.toContain(D.id);
  for (const visitor of [guest, author]) {
    for (const rest of ['districts', 'categories', 'units']) {
      const status = async () => (await visitor.get(`/cities/${D.id}/${rest}`)).status();
      await expect.poll(status, LATER).toBe(404);
    }
  }

  const email = newAddress('staff');
  const wish = { name: 'Petro Koval', email, cityId: D.id, role: 'CONTROLLER', locale: 'uk' };
  const refused = await guest.post('/staff/access-requests', wish, 400);
  expect(await refused.json()).toMatchObject({ code: 'VALIDATION_FAILED' });
  const saved = await query(
    stackEnv().IDENTITY_DATABASE_URL,
    'SELECT 1 FROM access_request WHERE email = $1',
    [email],
  );
  expect(saved).toEqual([]);

  const before = await stateOf(author);
  expect((await submit(author, next)).status()).toBe(404);
  expect(await stateOf(author)).toEqual(before);

  const env = stackEnv();
  const filters = async (token?: string) => {
    const answer = await fetch(`${innerUrl('catalog')}/internal/cities/${D.id}/filters`, {
      headers: token ? { 'x-msrp-service-token': token } : {},
    });
    return answer.status;
  };
  for (const token of [
    ...[undefined, 'guess', env.CATALOG_GATEWAY_TOKEN, env.CATALOG_IDENTITY_TOKEN],
    ...[env.CATALOG_MEDIA_TOKEN, env.CATALOG_ANALYTICS_TOKEN, env.CATALOG_NOTIFICATION_TOKEN],
  ]) {
    expect(await filters(token)).toBe(401);
  }
  expect(await filters(env.CATALOG_COMPLAINT_TOKEN)).toBe(200);
  const outside = await guest.api.get(`/internal/cities/${D.id}/filters`);
  expect(outside.status()).toBe(404);
});

const dayIn = (time: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, dateStyle: 'short' }).format(time);

test('stage3-disabled-city AC-06 ADM-01 ANL-03 E-05: a new time zone reaches the lists of a disabled city, and nothing opens', async () => {
  test.setTimeout(240_000);
  const { D } = cities;
  const { CT } = people;
  const { id, createdAt } = complaint;
  const kyivDay = dayIn(createdAt, KYIV);
  const zone = ['Pacific/Kiritimati', 'Pacific/Pago_Pago'].find(
    (it) => dayIn(createdAt, it) !== kyivDay,
  );
  if (!zone) throw new Error('Both zones have the day of Kyiv');
  const isOn = async (day: string) => {
    const path = `/staff/complaints?from=${day}&to=${day}&limit=100`;
    const { items } = await CT.visitor.json<StaffComplaintPage>(CT.visitor.get(path, 200));
    return items.some((it) => it.id === id);
  };
  expect(await isOn(kyivDay)).toBe(true);
  expect(await isOn(dayIn(createdAt, zone))).toBe(false);

  await change(D.id, { timezone: zone });
  await expect.poll(() => isOn(dayIn(createdAt, zone)), { timeout: 60_000 }).toBe(true);
  expect(await isOn(kyivDay)).toBe(false);

  // The change of the time zone has come, and the city is closed all the same.
  const guest = await Visitor.open();
  const history = async () => {
    const answer = await guest.get(`/objects/${D.places[0]?.objectId}/complaints`);
    return answer.status() === 200 && (await answer.text()).includes(id);
  };
  await guest.get(`/complaints/${id}`, 404);
  expect(await history()).toBe(false);
  expect((await submit(author, next)).status()).toBe(404);
  expect((await ownPage(author, id)).id).toBe(id);

  await change(D.id, { enabled: true });
  const status = async () => (await guest.get(`/complaints/${id}`)).status();
  await expect.poll(status, LATER).toBe(200);
  expect(await history()).toBe(true);
});
