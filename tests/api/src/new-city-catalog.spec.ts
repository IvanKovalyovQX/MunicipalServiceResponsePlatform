import { randomInt, randomUUID } from 'node:crypto';
import type {
  AdminCategory,
  AdminDepartment,
  AdminRejectionReason,
  AdminUnit,
  City,
} from '@msrp/contracts';
import type { OsmElement } from 'geo-service/map-import/domain/osm';
import { photo } from 'media-service/test-files';
import pg from 'pg';
import { stackEnv } from '../stack/env.ts';
import { complaintRows, photoInCity, query, send, TEXT } from './fixtures/complaints.ts';
import { expectHidden, inner, prepared, PUBLIC } from './fixtures/hidden-city.ts';
import {
  cancel,
  ended,
  firstEdition,
  houseOf,
  place,
  publish,
  readUpdate,
  report,
  serveData,
  type Edition,
} from './fixtures/map-update.ts';
import {
  categoryAt,
  cityPages,
  departmentAt,
  inCity,
  logOf,
  names,
  READS,
  reasonAt,
  ruleOf,
  thresholdAt,
  unitIn,
  withoutId,
  writesOf,
  type Pages,
} from './fixtures/city-pages.ts';
import { addedCity, changed, cityNow, newRelation } from './fixtures/new-city.ts';
import { CITY_A, listAll, newAddress, rootVisitor, signedInResident } from './fixtures/people.ts';
import { card, member, UNKNOWN } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';

/**
 * stage3-new-city-catalog. One after another: one map update runs at a time on the platform, and
 * the tests follow one city from its first map to its opening and disabling.
 */
test.describe.configure({ mode: 'serial', timeout: 180_000 });

/** The stack synchronises every second. */
const SOON = { timeout: 30_000, intervals: [300] };
let admin: Visitor;
let guest: Visitor;
let panel: ReturnType<typeof cityPages>;
const made: string[] = [];
const fullData = () => firstEdition(randomInt(10_000_000, 2_000_000_000));
/** Another element of the same shape, 800 m to the east of where the city ends. */
const moved = <T extends OsmElement>(element: T): T => {
  const shift = place(800, 0).lon - place(0, 0).lon;
  const copy = JSON.parse(JSON.stringify(element), (key, value: unknown) =>
    key === 'lon' && typeof value === 'number' ? value + shift : value,
  ) as T;
  return { ...copy, id: element.id + 5_000 };
};

async function publishMap(id: string) {
  const [updateId] = await report(admin, id);
  await publish(admin, id, updateId, { reviewed: true }, 202);
  expect(await ended(admin, id)).toMatchObject({ id: updateId, state: 'PUBLISHED' });
}
async function newCity(edition: Edition) {
  const relation = newRelation();
  await serveData(relation, edition);
  const { id } = await addedCity(admin, relation);
  made.push(id);
  return { id, relation };
}

const statusOf = async (path: string, by = admin) => (await by.get(path)).status();
const hasCatalog = (id: string) =>
  expect.poll(() => statusOf(inCity(id, 'categories')), SOON).toBe(200);
const isCounted = (id: string) =>
  expect.poll(() => statusOf(`/cities/${id}/categories`, guest), SOON).toBe(200);

/** A session that keeps the catalog from counting a city as open. */
let holder: pg.Client | undefined;
async function holdCatalogRow(id: string): Promise<void> {
  holder = new pg.Client({ connectionString: stackEnv().CATALOG_DATABASE_URL });
  holder.on('error', () => undefined);
  await holder.connect();
  await holder.query(`BEGIN; SET LOCAL idle_in_transaction_session_timeout = '60s'`);
  const { rowCount } = await holder.query('SELECT 1 FROM city WHERE id = $1 FOR UPDATE', [id]);
  expect(rowCount).toBe(1);
}
async function letGo(): Promise<void> {
  const client = holder;
  holder = undefined;
  await client?.end();
}

/**
 * Nobody can send a file for a city that is not open: its limits are not there. So it is sent for
 * another city, and the one own row is moved.
 */
async function photoFor(author: Visitor, cityId: string): Promise<string> {
  const id = await photoInCity(author, CITY_A, await photo('png', 80, 60));
  const url = stackEnv().MEDIA_DATABASE_URL;
  await query(url, 'UPDATE media SET city_id = $2 WHERE id = $1', [id, cityId]);
  const [row] = await query(url, 'SELECT city_id FROM media WHERE id = $1', [id]);
  expect(row).toEqual({ city_id: cityId });
  return id;
}

test.beforeAll(async () => {
  [admin, guest] = await Promise.all([rootVisitor('adminPanel'), Visitor.open()]);
  panel = cityPages(admin);
});
test.afterEach(letGo);
test.afterAll(async () => {
  for (const id of made) {
    const { update } = await readUpdate(admin, id);
    if (update) await cancel(admin, id, update.id);
    await query(stackEnv().GEO_DATABASE_URL, `UPDATE city SET status = 'DISABLED' WHERE id = $1`, [
      id,
    ]);
  }
});

const edition = fullData();
let cityP: Awaited<ReturnType<typeof newCity>>;
let cityN: Awaited<ReturnType<typeof newCity>>;

test('stage3-new-city-catalog AC-02 AC-01 (the list) ADM-01 ADM-06 D-01 D-02: a city gets its catalog with its first map', async () => {
  [cityP, cityN] = [await newCity(edition), await newCity(fullData())];
  const { id } = cityP;
  for (const page of READS) await admin.get(inCity(id, page), 404);
  await publishMap(id);
  await hasCatalog(id);

  const { settings, categories, departments, routes, units, reasons } = await panel.pagesOf(id);
  expect([categories, departments, reasons].map((list) => list.length)).toEqual([5, 5, 4]);
  expect(settings).toEqual({
    ...{ resolutionHours: 336, reopenWindowHours: 168, complaintsPerDay: 10 },
    ...{ maxPhotos: 5, maxPhotoBytes: 10_485_760, maxVideos: 1, maxVideoBytes: 104_857_600 },
  });
  expect(units).toHaveLength(10);
  expect(new Set(units.map((it) => `${it.departmentId} ${it.districtId}`)).size).toBe(10);
  expect(new Set(units.map((it) => it.overdueThresholdPercent))).toEqual(new Set([20]));
  const rules = routes.flatMap((it) => it.rules.map(({ unit }) => [it.departmentId, unit]));
  expect(rules).toHaveLength(10);
  for (const [departmentId, unit] of rules)
    expect(unit).toMatchObject({ departmentId, active: true });

  for (const page of READS) await admin.get(inCity(cityN.id, page), 404);
  await admin.post(inCity(cityN.id, 'departments'), { name: names('Служба') }, 404);
  const settingsChange = { seen: settings, wanted: settings };
  await admin.call('PUT', inCity(cityN.id, 'settings'), settingsChange, 404);

  const listed = await prepared();
  const districts = new Map(units.map((it) => [it.districtId, it.districtName]));
  expect(districts.size).toBe(2);
  const found = listed.find((city) => city.id === id)!;
  expect(new Map(found.districts.map((it) => [it.id, it.name]))).toEqual(districts);
  expect(found.districts).toHaveLength(2);
  const others = listed.map((city) => city.id);
  for (const other of [cityN.id, CITY_A]) expect(others).not.toContain(other);
});

test('stage3-new-city-catalog AC-04 ADM-01 D-03: residents and other services learn nothing of it', async () => {
  const { id } = cityP;
  await expectHidden(guest, id);
  // The same reads work for a city that is open.
  for (const read of PUBLIC) await guest.get(`/cities/${CITY_A}/${read}`, 200);
  const statuses = (await inner(CITY_A)).map(({ status }) => status);
  expect(statuses).toEqual([200, 200, 200, 200, 200]);

  const visitor = await Visitor.open('servicePortal');
  const { units } = await panel.pagesOf(id);
  const ask = async (cityId: string, unitIds: string[]) => {
    const body = { name: 'Petro Koval', role: 'EXECUTOR', locale: 'uk', cityId, unitIds };
    const answer = await visitor.post('/staff/access-requests', {
      ...{ ...body, email: newAddress('staff') },
    });
    return [answer.status(), ((await answer.json()) as { code: string }).code];
  };
  const refusal = await ask(id, [units[0]!.id]);
  expect(refusal[0]).toBeGreaterThanOrEqual(400);
  expect(refusal).toEqual(await ask(UNKNOWN, [units[0]!.id]));
});

test('stage3-new-city-catalog AC-03 (who may not) ADM-01 ADM-10 ROLE-02: nobody else reads or changes it', async () => {
  const { id } = cityP;
  const [pages, log] = [await panel.pagesOf(id), await logOf(id)];
  const [{ visitor: resident }, ...staff] = await Promise.all([
    signedInResident(),
    member(admin, 'EXECUTOR'),
    member(admin, 'CONTROLLER'),
    member(admin, 'PORTAL_ADMIN'),
  ]);
  const writes = writesOf(id, pages);
  for (const [who, status] of [
    ...[guest, resident].map((visitor) => [visitor, 401] as const),
    ...staff.map(({ visitor }) => [visitor, 403] as const),
  ]) {
    for (const page of READS) await who.get(inCity(id, page), status);
    for (const { method, path, body } of writes) await who.call(method, path, body, status);
  }
  for (const { method, path, body } of writes) {
    await admin.call(method, path, body, 403, { 'x-msrp-csrf': '' });
  }
  expect(await panel.pagesOf(id)).toEqual(pages);
  expect(await logOf(id)).toEqual(log);
});

test('stage3-new-city-catalog AC-03 ADM-06 ADM-08 ADM-10 D-02: a platform admin changes all of it before the opening', async () => {
  const { id } = cityP;
  const first = await panel.pagesOf(id);
  const [main, other] = first.departments;
  const examples = { uk: 'Приклад', en: 'Example' };

  const added = await panel.logged(id, 'CATEGORY created', () =>
    panel.create<AdminCategory>(inCity(id, 'categories'), {
      ...{ name: names('Категорія'), examples, departmentId: main!.id },
    }),
  );
  const edited = await panel.logged(id, 'CATEGORY updated', () =>
    panel.put<AdminCategory>(categoryAt(added), { ...withoutId(added), name: names('Категорія') }),
  );
  const off = await panel.logged(id, 'CATEGORY disabled', () =>
    panel.put<AdminCategory>(categoryAt(added), { ...withoutId(edited), enabled: false }),
  );
  const before = [await panel.pagesOf(id), await logOf(id)];
  const old = await admin.call('PUT', categoryAt(added), withoutId(edited), 409);
  expect(await old.json()).toMatchObject({ code: 'VERSION_CONFLICT' });
  expect([await panel.pagesOf(id), await logOf(id)]).toEqual(before);
  const on = await panel.logged(id, 'CATEGORY enabled', () =>
    panel.put<AdminCategory>(categoryAt(added), { ...withoutId(off), enabled: true }),
  );
  const last = await panel.put<AdminCategory>(categoryAt(added), {
    ...withoutId(on),
    enabled: false,
  });
  await panel.logged(id, 'CATEGORY deleted', () =>
    expect
      .poll(
        async () =>
          (await admin.call('DELETE', `${categoryAt(added)}?version=${last.version}`)).status(),
        { timeout: 20_000 },
      )
      .toBe(204),
  );

  const service = await panel.logged(id, 'DEPARTMENT created', () =>
    panel.create<AdminDepartment>(inCity(id, 'departments'), { name: names('Служба') }),
  );
  expect((await panel.pagesOf(id)).units).toHaveLength(12);
  const renamed = await panel.logged(id, 'DEPARTMENT updated', () =>
    panel.put<AdminDepartment>(departmentAt(service), {
      version: service.version,
      name: names('Служба'),
    }),
  );
  await panel.logged(id, 'DEPARTMENT deleted', () =>
    admin.call('DELETE', `${departmentAt(service)}?version=${renamed.version}`, undefined, 204),
  );

  const { id: categoryId, rules } = first.routes[0]!;
  const districtId = rules[0]!.district.id;
  const target = unitIn(first, other!.id, districtId).id;
  for (const unitId of [target, null, rules[0]!.unit!.id]) {
    const now = await panel.pagesOf(id);
    const rule = await panel.logged(id, 'CATEGORY routed', () =>
      panel.setRoute(now, categoryId, districtId, unitId),
    );
    expect(rule).toMatchObject({ unit: unitId && { id: unitId } });
  }

  const { settings } = first;
  const wanted = { ...settings, complaintsPerDay: 7 };
  const saved = await panel.logged(id, 'SETTINGS changed', () =>
    panel.put(inCity(id, 'settings'), { seen: settings, wanted }),
  );
  expect(saved).toEqual(wanted);

  const reason = await panel.logged(id, 'REJECTION_REASON created', () =>
    panel.create<AdminRejectionReason>(inCity(id, 'rejection-reasons'), { name: names('Причина') }),
  );
  const better = await panel.logged(id, 'REJECTION_REASON updated', () =>
    panel.put<AdminRejectionReason>(reasonAt(reason), {
      ...withoutId(reason),
      name: names('Причина'),
    }),
  );
  await panel.logged(id, 'REJECTION_REASON disabled', () =>
    panel.put(reasonAt(reason), { ...withoutId(better), enabled: false }),
  );

  const unit = first.units[0]!;
  const judged = await panel.logged(id, 'DEPARTMENT threshold_changed', () =>
    panel.put<AdminUnit>(thresholdAt(unit), { seenPercent: 20, percent: 35 }),
  );
  expect(judged.overdueThresholdPercent).toBe(35);
  const actors = (await logOf(id)).map((row) => row.actor_id);
  expect(new Set(actors).size).toBe(1);
  await expectHidden(guest, id);
});

test('stage3-new-city-catalog AC-08 ADM-04 ADM-06 D-07: a second map before the opening is followed, and changes stay', async () => {
  const { id, relation } = cityP;
  const first = await panel.pagesOf(id);
  const [west, east] = edition.districts;
  const nameOf = (it: typeof west) => it!.tags!.name!;
  const districtNamed = (pages: Pages, name: string) =>
    pages.units.find((it) => it.districtName.uk === name)!.districtId;
  const [westId, eastId] = [west, east].map((it) => districtNamed(first, nameOf(it)));
  const category = first.routes[1]!;
  await panel.setRoute(first, category.id, westId!, null);
  const department = first.departments[2]!;
  const name = names('Служба');
  await panel.put(departmentAt(department), { version: department.version, name });

  // East is gone, and there is one further east: on the ground of East it would be East again.
  const third = { ...moved(east!), tags: { ...east!.tags, name: 'Новий район' } };
  await serveData(relation, {
    ...edition,
    districts: [west!, third],
    buildings: {
      [west!.id]: edition.buildings[west!.id]!,
      [third.id]: edition.buildings[east!.id]!.map(moved),
    },
  });
  await publishMap(id);
  await expect.poll(async () => (await panel.pagesOf(id)).units.length, SOON).toBe(15);

  const now = await panel.pagesOf(id);
  const thirdId = districtNamed(now, 'Новий район');
  const inDistrict = (districtId: string) => now.units.filter((it) => it.districtId === districtId);
  expect(inDistrict(thirdId).map((it) => it.districtActive)).toEqual(Array(5).fill(true));
  expect(inDistrict(eastId!).map((it) => it.districtActive)).toEqual(Array(5).fill(false));
  expect(new Set(inDistrict(eastId!).map((it) => it.id))).toEqual(
    new Set(first.units.filter((it) => it.districtId === eastId).map((it) => it.id)),
  );
  for (const { id: categoryId, departmentId } of now.routes) {
    expect(ruleOf(now, categoryId, thirdId)).toMatchObject({
      unit: { departmentId, active: true },
    });
    expect(ruleOf(now, categoryId, eastId!).district.active).toBe(false);
    const inWest = ruleOf(now, categoryId, westId!).unit;
    expect(inWest === null).toBe(categoryId === category.id);
  }
  expect(now.departments.find((it) => it.id === department.id)?.name).toEqual(name);
  expect(await cityNow(admin, id)).toMatchObject({ enabled: false, awaitsOpening: true });
  await expectHidden(guest, id);
});

test('stage3-new-city-catalog AC-05 AC-06 ADM-01 ADM-06 LIF-02 D-05 D-06: the opening keeps every change, and no complaint comes before the catalog knows of it', async () => {
  const { id } = cityP;
  const start = await panel.pagesOf(id);
  const objectId = await houseOf(id, '4');
  const [house] = await query<{ district_id: string }>(
    stackEnv().GEO_DATABASE_URL,
    'SELECT district_id FROM geo_object WHERE id = $1',
    [objectId],
  );
  const districtId = house!.district_id;
  const [doomed, routed] = [start.categories[4]!, start.categories[0]!];
  await panel.removeCategory(doomed);
  const added = await panel.create<AdminCategory>(inCity(id, 'categories'), {
    ...{ name: names('Категорія'), examples: { uk: 'Приклад', en: 'Example' } },
    departmentId: start.departments[0]!.id,
  });
  const elsewhere = start.departments.find((it) => it.id !== routed.departmentId)!;
  const target = unitIn(start, elsewhere.id, districtId).id;
  await panel.setRoute(start, routed.id, districtId, target);
  const wanted = { ...start.settings, resolutionHours: 72 };
  await panel.put(inCity(id, 'settings'), { seen: start.settings, wanted });
  const reason = await panel.create<AdminRejectionReason>(inCity(id, 'rejection-reasons'), {
    name: names('Причина'),
  });
  const before = await panel.pagesOf(id);
  const removed = before.routes.flatMap(({ rules }) => rules.filter((it) => it.unit === null));
  expect(removed.length).toBeGreaterThan(0);

  const { visitor: author } = await signedInResident();
  const mediaIds = [await photoFor(author, id)];
  const body = { objectId, categoryId: routed.id, description: TEXT, mediaIds };
  const key = randomUUID();
  const saved = () =>
    complaintRows<{ count: number }>(
      'SELECT count(*)::int AS count FROM complaint WHERE city_id = $1',
      [id],
    );
  await holdCatalogRow(id);
  await changed(admin, id, { enabled: true });
  expect((await listAll<City>(guest, '/cities')).map((city) => city.id)).toContain(id);
  const early = await send(author, body, key);
  expect([early.status(), ((await early.json()) as { code: string }).code]).toEqual([
    ...[502, 'UPSTREAM_UNAVAILABLE'],
  ]);
  expect(await saved()).toEqual([{ count: 0 }]);
  expect(await panel.pagesOf(id)).toEqual(before);
  await letGo();
  await isCounted(id);

  const sent = await send(author, body, key);
  expect(sent.status(), await sent.text()).toBe(201);
  const { id: complaintId } = (await sent.json()) as { id: string };
  const shown = await card({ visitor: await rootVisitor() }, complaintId);
  expect(shown).toMatchObject({ unit: { id: target }, districtId });
  expect(Date.parse(shown.dueAt) - Date.parse(shown.createdAt)).toBe(72 * 3_600_000);
  expect(await saved()).toEqual([{ count: 1 }]);

  const after = await panel.pagesOf(id);
  expect(after).toEqual(before);
  const ids = after.categories.map((it) => it.id);
  expect(ids).toContain(added.id);
  expect(ids).not.toContain(doomed.id);
  expect(after.reasons.map((it) => it.id)).toContain(reason.id);
  expect((await prepared()).map((city) => city.id)).not.toContain(id);
});

test('stage3-new-city-catalog AC-07 ADM-01 D-03 D-04: an opened city that is disabled has closed pages, and everybody else works as before', async () => {
  const { id } = cityP;
  const { categories } = await panel.pagesOf(id);
  const name = names('Категорія');
  await panel.put(categoryAt(categories[0]!), { ...withoutId(categories[0]!), name });
  const [pages, log] = [await panel.pagesOf(id), await logOf(id)];
  await changed(admin, id, { enabled: false });
  await expect.poll(() => statusOf(`/cities/${id}/categories`, guest), SOON).toBe(404);

  for (const page of READS) await admin.get(inCity(id, page), 404);
  const [category] = writesOf(id, pages);
  for (const { method, path, body } of writesOf(id, pages)) {
    const valid = path.endsWith('/categories')
      ? { ...(category!.body as object), version: undefined, enabled: undefined }
      : body;
    await admin.call(method, path, valid, 404);
  }
  expect(await logOf(id)).toEqual(log);
  expect((await prepared()).map((city) => city.id)).not.toContain(id);
  const known = new Map((await inner(id)).map(({ read, status }) => [read, status]));
  expect([known.get('units'), known.get('filters')]).toEqual([200, 200]);
  await guest.get(`/cities/${id}/rejection-reasons`, 200);

  await changed(admin, id, { enabled: true });
  await isCounted(id);
  const again = await panel.pagesOf(id);
  expect(again).toEqual(pages);
  expect(again.categories.find((it) => it.id === categories[0]!.id)?.name).toEqual(name);
});

test('stage3-new-city-catalog AC-06 (an unready city) ADM-01 D-06: a city with a missing route and no enabled category is opened', async () => {
  const { id } = cityN;
  await publishMap(id);
  await hasCatalog(id);
  const first = await panel.pagesOf(id);
  const { id: categoryId, rules } = first.routes[0]!;
  await panel.setRoute(first, categoryId, rules[0]!.district.id, null);
  for (const category of first.categories) {
    await panel.put(categoryAt(category), { ...withoutId(category), enabled: false });
  }
  const before = await panel.pagesOf(id);
  await changed(admin, id, { enabled: true });
  await isCounted(id);
  const after = await panel.pagesOf(id);
  expect(after).toEqual(before);
  expect(after.categories.map((it) => it.enabled)).toEqual(Array(5).fill(false));
  expect(ruleOf(after, categoryId, rules[0]!.district.id).unit).toBeNull();
});
