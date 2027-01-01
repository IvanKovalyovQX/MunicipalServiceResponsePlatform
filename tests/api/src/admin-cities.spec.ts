import { randomUUID } from 'node:crypto';
import type { AdminCity, ChangeCity, City, SubmittedComplaint } from '@msrp/contracts';
import { photo } from 'media-service/test-files';
import pg from 'pg';
import { stackEnv } from '../stack/env.ts';
import {
  categoryIn,
  contentOf,
  photoInCity,
  query,
  send as submit,
  stateOf,
  submitted,
} from './fixtures/complaints.ts';
import { accountId } from './fixtures/media.ts';
import { ownPage } from './fixtures/moderation.ts';
import { askAllCities, ownCity, unitCount, type OwnCity } from './fixtures/own-city.ts';
import {
  CITY_A,
  CITY_B,
  listAll,
  rootVisitor,
  signedInResident,
  unitsOf,
} from './fixtures/people.ts';
import { card, member, UNKNOWN } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';
import { expectSchema } from './openapi.ts';

/** Only cities of their own: other files read the seeded ones. */
const made: OwnCity[] = [];
let admin: Visitor;
/** The other cities of the tests share one name, so every new name says whose it is. */
const mark = () => randomUUID().slice(0, 8);

async function newCity(timeZone?: string): Promise<OwnCity> {
  const city = await ownCity(timeZone);
  made.push(city);
  return city;
}
test.beforeAll(async () => {
  admin = await rootVisitor('adminPanel');
});
test.afterAll(() => Promise.all(made.map(({ close }) => close())));

const read = () => listAll<AdminCity>(admin, '/admin/cities');
async function seen(id: string): Promise<AdminCity> {
  const found = (await read()).find((city) => city.id === id);
  if (!found) throw new Error('No such city');
  return expectSchema('AdminCity', found);
}
const publicCity = async (id: string) =>
  (await listAll<City>(admin, '/cities')).find((city) => city.id === id);
const bodyOf = (
  { version, name, timezone, enabled }: AdminCity,
  over: Partial<ChangeCity> = {},
): ChangeCity => ({ version, name, timezone, enabled, ...over });
const put = (id: string, body: object, expected?: number, visitor = admin) =>
  visitor.call('PUT', `/admin/cities/${id}`, body, expected);
/** With the version of now. Nothing below waits for a change of the city itself. */
async function change(id: string, over: Partial<ChangeCity>): Promise<AdminCity> {
  const before = await seen(id);
  const answer = await put(id, bodyOf(before, over), 200);
  const after = expectSchema('AdminCity', await answer.json());
  expect(after.version).toBe(before.version + 1);
  return after;
}
const refusal = (code: string, field?: string, reason?: string) => ({
  ...{ code, ...(field && { errors: [{ field, reason }] }) },
});
const inGeo = <T extends pg.QueryResultRow>(text: string, values: unknown[] = []) =>
  query<T>(stackEnv().GEO_DATABASE_URL, text, values);
const logOf = (id: string) =>
  inGeo(
    `SELECT actor_id, city_id, entity_type, entity_id, action, old_value, new_value, created_at
     FROM geo_audit_log WHERE city_id = $1 ORDER BY created_at`,
    [id],
  );

test('stage3-cities AC-01 ADM-01 ROLE-01 ROLE-02: only a platform admin reads and changes the cities', async () => {
  const { id } = await newCity();
  await expect.poll(() => unitCount(id), { timeout: 20_000 }).toBe(10);
  const before = await seen(id);
  const wanted = bodyOf(before, {
    name: { uk: `Чуже ${mark()}`, en: `Foreign ${mark()}` },
    defaultLanguage: 'en',
  });
  const { visitor: resident } = await signedInResident();
  const staff = await Promise.all(
    (['EXECUTOR', 'CONTROLLER', 'PORTAL_ADMIN'] as const).map((role) => member(admin, role)),
  );
  for (const [visitor, status, code] of [
    [await Visitor.open('adminPanel'), 401, 'UNAUTHENTICATED'],
    [resident, 401, 'UNAUTHENTICATED'],
    ...staff.map(({ visitor }) => [visitor, 403, 'FORBIDDEN'] as const),
  ] as const) {
    for (const answer of [
      await visitor.get('/admin/cities', status),
      await put(id, wanted, status, visitor),
    ]) {
      expect(await answer.json()).toMatchObject({ code });
    }
  }
  const withoutHeader = await admin.call('PUT', `/admin/cities/${id}`, wanted, 403, {
    'x-msrp-csrf': '',
  });
  expect(await withoutHeader.json()).toMatchObject({ code: 'CSRF_REJECTED' });
  expect(await (await put(UNKNOWN, wanted, 404)).json()).toMatchObject({ code: 'NOT_FOUND' });
  expect(await seen(id)).toEqual(before);
  expect(await logOf(id)).toEqual([]);

  const answer = await admin.get('/admin/cities', 200);
  expect(answer.headers()['cache-control']).toBe('no-store');
  expectSchema('AdminCityPage', await answer.json());
});

test('stage3-cities AC-02 (the data only) ADM-01 D-05: the list has disabled cities too', async () => {
  const [a, b] = [await newCity(), await newCity()];
  await change(b.id, { enabled: false });
  const cities = await read();
  const common = {
    ...{ name: { uk: 'Власне місто', en: 'Own City' }, timezone: 'Europe/Kyiv' },
    ...{ defaultLanguage: 'uk', awaitsOpening: false, hasMap: true },
  };
  expect(cities.find(({ id }) => id === a.id)).toEqual({
    ...{ ...common, id: a.id, enabled: true, version: 1 },
  });
  expect(cities.find(({ id }) => id === b.id)).toEqual({
    ...{ ...common, id: b.id, enabled: false, version: 2 },
  });
  expect(await publicCity(a.id)).toBeDefined();
  expect(await publicCity(b.id)).toBeUndefined();
});

test('stage3-cities AC-03 (the server only) ADM-01 D-08: names are cleaned, checked and used once', async () => {
  const [a, b] = [await newCity(), await newCity()];
  const own = mark();
  await change(b.id, { name: { uk: `Бета ${own}`, en: `Beta ${own}` } });
  await change(b.id, { enabled: false });

  const name = { uk: `Нове місто ${own}`, en: `New Town ${own}` };
  expect((await change(a.id, { name: { ...name, uk: `  Нове   місто ${own} ` } })).name).toEqual(
    name,
  );
  const saved = await seen(a.id);
  expect(saved.name).toEqual(name);
  expect((await publicCity(a.id))?.name).toEqual(name);

  for (const [over, status, problem] of [
    [{ en: '' }, 400, refusal('VALIDATION_FAILED', 'name.en', 'REQUIRED')],
    [{ uk: 'М' }, 400, refusal('VALIDATION_FAILED', 'name.uk', 'TOO_SHORT')],
    [{ en: 'x'.repeat(81) }, 400, refusal('VALIDATION_FAILED', 'name.en', 'TOO_LONG')],
    [{ uk: 'Мі\u0007сто' }, 400, refusal('VALIDATION_FAILED', 'name.uk', 'INVALID')],
    [{ en: `beta ${own}` }, 409, refusal('CONFLICT', 'name.en', 'REUSED')],
  ] as const) {
    const answer = await put(a.id, bodyOf(saved, { name: { ...name, ...over } }), status);
    expect(await answer.json()).toMatchObject(problem);
    expect(await seen(a.id)).toEqual(saved);
  }

  // Too short for a mark, so two of twenty thousand signs, and only for a moment.
  const sign = () => String.fromCodePoint(0x4e00 + Math.floor(Math.random() * 20_000));
  const short = { uk: sign() + sign(), en: sign() + sign() };
  expect((await change(a.id, { name: short })).name).toEqual(short);
  const long = { uk: own.padEnd(80, 'ї'), en: own.padEnd(80, 'x') };
  expect((await change(a.id, { name: long })).name).toEqual(long);
});

test('stage3-cities AC-03 (at the same time) ADM-01 D-08: two cities cannot get one name', async () => {
  const cities = [await newCity(), await newCity()];
  const own = mark();
  const name = { uk: `Одне ${own}`, en: `One ${own}` };
  const bodies = await Promise.all(cities.map(async ({ id }) => bodyOf(await seen(id), { name })));
  const answers = await Promise.all(cities.map(({ id }, index) => put(id, bodies[index] ?? {})));
  expect(answers.map((answer) => answer.status()).toSorted()).toEqual([200, 409]);
  expect((await read()).filter((city) => city.name.en === name.en)).toHaveLength(1);
});

/** What a resident sends about the first building of the city. */
async function contentIn(author: Visitor, city: OwnCity) {
  return contentOf(author, {
    objectId: city.places[0]?.objectId ?? '',
    categoryId: await categoryIn(author, city.id),
    mediaIds: [await photoInCity(author, city.id, await photo('png', 80, 60))],
  });
}

test('stage3-cities AC-04 (the server only) ADM-01 ANL-03 D-01 D-09: a new time zone leaves submitted complaints as they are', async () => {
  test.setTimeout(120_000);
  const a = await newCity();
  await expect.poll(() => unitCount(a.id), { timeout: 20_000 }).toBe(10);
  const { visitor: author } = await signedInResident();
  const portalAdmin = await member(admin, 'PORTAL_ADMIN', { cityId: a.id });
  const { id: complaint } = await submitted(author, await contentIn(author, a));
  const { dueAt } = await card(portalAdmin, complaint);
  expect((await ownPage(author, complaint)).timeZone).toBe('Europe/Kyiv');

  await change(a.id, { timezone: 'Asia/Tokyo' });
  const saved = await seen(a.id);
  expect(saved.timezone).toBe('Asia/Tokyo');
  expect((await publicCity(a.id))?.timezone).toBe('Asia/Tokyo');
  expect((await ownPage(author, complaint)).timeZone).toBe('Europe/Kyiv');
  expect((await card(portalAdmin, complaint)).dueAt).toBe(dueAt);

  for (const timezone of [
    ...['Europe/Kiev', 'UTC', 'Etc/GMT+2', '+02:00', 'EST', 'europe/kyiv', 'Mars/Base', ''],
  ]) {
    const answer = await put(a.id, bodyOf(saved, { timezone }), 400);
    expect(await answer.json(), timezone).toMatchObject(
      refusal('VALIDATION_FAILED', 'timezone', 'INVALID'),
    );
  }
  expect(await seen(a.id)).toEqual(saved);

  const old = await newCity('Europe/Kiev');
  const name = { uk: `Давнє ${mark()}`, en: `Old ${mark()}` };
  expect(await change(old.id, { name })).toMatchObject({ name, timezone: 'Europe/Kiev' });
});

test('stage3-cities AC-05 ADM-01 D-05: a disabled city takes no complaints, and comes back as it was', async () => {
  test.setTimeout(180_000);
  const a = await newCity();
  await expect.poll(() => unitCount(a.id), { timeout: 20_000 }).toBe(10);
  const { visitor: author } = await signedInResident();
  const { id: complaint } = await submitted(author, await contentIn(author, a));
  const next = await contentIn(author, a);
  const units = await unitsOf(a.id);
  const [categories, districts] = [`/cities/${a.id}/categories`, `/cities/${a.id}/districts`];
  await author.get(districts, 200);
  expect(await publicCity(a.id)).toBeDefined();
  const before = await stateOf(author);

  await change(a.id, { enabled: false });
  expect(await publicCity(a.id)).toBeUndefined();
  await author.get(districts, 404);
  expect((await submit(author, next)).status()).toBe(404);
  expect(await stateOf(author)).toEqual(before);
  const statusOf = async (path: string) => (await author.get(path)).status();
  await expect.poll(() => statusOf(categories), { timeout: 120_000 }).toBe(404);
  expect((await ownPage(author, complaint)).id).toBe(complaint);

  await change(a.id, { enabled: true });
  expect(await publicCity(a.id)).toBeDefined();
  await author.get(districts, 200);
  await expect.poll(() => statusOf(categories), { timeout: 120_000 }).toBe(200);
  const byId = (one: { id: string }, two: { id: string }) => one.id.localeCompare(two.id);
  expect((await unitsOf(a.id)).toSorted(byId)).toEqual(units.toSorted(byId));
  let accepted: SubmittedComplaint | undefined;
  await expect
    .poll(
      async () => {
        const answer = await submit(author, next);
        if (answer.status() === 201) accepted = (await answer.json()) as SubmittedComplaint;
        return answer.status();
      },
      { timeout: 120_000 },
    )
    .toBe(201);
  expect((await ownPage(author, accepted?.id ?? '')).id).toBe(accepted?.id);
});

test('stage3-cities AC-08 (the server only) ADM-01 D-07: the second of two admins overwrites nothing', async () => {
  const { id } = await newCity();
  const second = await rootVisitor('adminPanel');
  const old = await seen(id);
  const own = mark();
  const name = { uk: `Перше ${own}`, en: `First ${own}` };
  const now = await change(id, { name });

  const other = bodyOf(old, { name: { uk: `Друге ${own}`, en: `Second ${own}` } });
  for (const stale of [other, bodyOf(old, { name })]) {
    const answer = await put(id, stale, 409, second);
    expect(await answer.json()).toMatchObject({ code: 'VERSION_CONFLICT' });
    expect(await seen(id)).toEqual(now);
  }
  expect(await (await put(id, bodyOf(now), 200, second)).json()).toEqual(now);
  expect(await seen(id)).toEqual(now);
  expect(await logOf(id)).toHaveLength(1);
});

test('stage3-cities AC-08 (a lock on the city only) ADM-01 C-2: a change that has to wait too long is refused and not saved later', async () => {
  const { id } = await newCity();
  const before = await seen(id);
  const wanted = bodyOf(before, { timezone: 'Asia/Tokyo' });
  // What a map import does with a city while it runs.
  const holder = new pg.Client({ connectionString: stackEnv().GEO_DATABASE_URL });
  await holder.connect();
  try {
    await holder.query('BEGIN');
    await holder.query('SELECT 1 FROM city WHERE id = $1 FOR UPDATE', [id]);
    const start = performance.now();
    const answer = await put(id, wanted, 503);
    expect(performance.now() - start).toBeLessThan(5_000);
    expect(await answer.json()).toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    // Residents do not wait.
    expect((await publicCity(id))?.timezone).toBe('Europe/Kyiv');
    await holder.query('ROLLBACK');
  } finally {
    await holder.end();
  }
  expect(await seen(id)).toEqual(before);
  expect(await logOf(id)).toEqual([]);
  // The version is still the present one, so nothing was saved after the lock was gone.
  await put(id, wanted, 200);
});

test('stage3-cities AC-09 (the rows and the table) ADM-10: each saved change is logged once and for good', async () => {
  const { id } = await newCity();
  const [first, actor] = [await seen(id), await accountId(admin, 'staff')];
  const start = Date.now();
  const own = mark();
  const name = { uk: `Журнал ${own}`, en: `Log ${own}` };
  await change(id, { name });
  await change(id, { timezone: 'Asia/Tokyo' });
  await change(id, { enabled: false });
  const last = await change(id, { enabled: true });
  await put(id, bodyOf(last), 200);
  await put(id, bodyOf(first), 409);
  await put(id, bodyOf(last, { timezone: 'UTC' }), 400);

  const rows = await logOf(id);
  const states = [
    { name: first.name, timezone: 'Europe/Kyiv', enabled: true },
    { name, timezone: 'Europe/Kyiv', enabled: true },
    { name, timezone: 'Asia/Tokyo', enabled: true },
    { name, timezone: 'Asia/Tokyo', enabled: false },
    { name, timezone: 'Asia/Tokyo', enabled: true },
  ].map((state) => ({ ...state, defaultLanguage: 'uk' }));
  const actions = ['updated', 'updated', 'disabled', 'enabled'];
  expect(rows).toEqual(
    actions.map((action, index) => ({
      ...{ actor_id: actor, city_id: id, entity_type: 'CITY', entity_id: id, action },
      ...{ old_value: states[index], new_value: states[index + 1] },
      created_at: expect.any(Date) as Date,
    })),
  );
  for (const { created_at } of rows as { created_at: Date }[]) {
    // The services and the database run on this computer.
    expect(created_at.getTime()).toBeGreaterThanOrEqual(start - 1_000);
    expect(created_at.getTime()).toBeLessThanOrEqual(Date.now() + 1_000);
  }
  for (const statement of [
    `UPDATE geo_audit_log SET action = 'updated' WHERE city_id = '${id}'`,
    `DELETE FROM geo_audit_log WHERE city_id = '${id}'`,
    'TRUNCATE geo_audit_log',
  ]) {
    await expect(inGeo(statement), statement).rejects.toThrow('geo_audit_log is append-only');
  }
  expect(await logOf(id)).toEqual(rows);
});

test('stage3-city-language AC-06 AC-09 (the column of a migrated database) ADM-01 ROLE-02: every read of a city but the internal one gives its language', async () => {
  // Inserted without the language, as an import does.
  const { id } = await newCity();
  const guest = await Visitor.open('citizenWeb');
  const open = await listAll<City>(guest, '/cities');
  const all = await read();
  for (const known of [CITY_A, CITY_B, id]) {
    const shown = expectSchema(
      'City',
      open.find((city) => city.id === known),
    );
    expect(shown.defaultLanguage).toBe('uk');
    expect(all.find((city) => city.id === known)?.defaultLanguage).toBe('uk');
  }
  for (const city of [...open, ...all]) expect(['uk', 'en']).toContain(city.defaultLanguage);
  const { items: internal } = (await (await askAllCities()).json()) as {
    items: { readonly id: string }[];
  };
  expect(internal.find((city) => city.id === id)).toBeDefined();
  for (const city of internal) expect(city).not.toHaveProperty('defaultLanguage');
});

test('stage3-city-language AC-07 ADM-01 ADM-10: the language is changed, checked and logged like the name', async () => {
  const { id } = await newCity();
  const first = await seen(id);
  const english = await change(id, { defaultLanguage: 'en' });
  expect(english).toEqual({ ...first, defaultLanguage: 'en', version: first.version + 1 });
  expect((await publicCity(id))?.defaultLanguage).toBe('en');

  const same = await put(id, bodyOf(english, { defaultLanguage: 'en' }), 200);
  expect(await same.json()).toEqual(english);
  expect(await logOf(id)).toHaveLength(1);

  // An older panel does not send the language.
  expect(bodyOf(english)).not.toHaveProperty('defaultLanguage');
  expect(await change(id, { enabled: false })).toMatchObject({ defaultLanguage: 'en' });
  const last = await change(id, { enabled: true });
  expect(last).toMatchObject({ enabled: true, defaultLanguage: 'en' });

  const rows = await logOf(id);
  const state = { name: first.name, timezone: first.timezone, enabled: true };
  const [before, after] = [
    { ...state, defaultLanguage: 'uk' },
    { ...state, defaultLanguage: 'en' },
  ];
  expect(rows).toMatchObject([
    { action: 'updated', old_value: before, new_value: after },
    { action: 'disabled', old_value: after, new_value: { ...after, enabled: false } },
    { action: 'enabled', old_value: { ...after, enabled: false }, new_value: after },
  ]);

  for (const defaultLanguage of ['de', 'UK', '', null]) {
    const answer = await put(id, { ...bodyOf(last), defaultLanguage }, 400);
    expect(await answer.json(), String(defaultLanguage)).toMatchObject(
      refusal('VALIDATION_FAILED', 'defaultLanguage', 'INVALID'),
    );
  }
  const stale = await put(id, bodyOf(first, { defaultLanguage: 'uk' }), 409);
  expect(await stale.json()).toMatchObject({ code: 'VERSION_CONFLICT' });
  expect(await seen(id)).toEqual(last);
  expect(await logOf(id)).toEqual(rows);
});
