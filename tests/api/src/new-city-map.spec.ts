import { randomInt } from 'node:crypto';
import type { AdminCity, City, StaffComplaint } from '@msrp/contracts';
import { photo } from 'media-service/test-files';
import pg from 'pg';
import { stackEnv } from '../stack/env.ts';
import { expectFiles, pathOf, readDraft } from './fixtures/boundary-city.ts';
import { categoryIn, photoInCity, submitted } from './fixtures/complaints.ts';
import { requestSearch } from './fixtures/map.ts';
import {
  cancel,
  ended,
  firstEdition,
  houseOf,
  inGeo,
  publish,
  readUpdate,
  report,
  serveData,
  start,
  type Edition,
} from './fixtures/map-update.ts';
import {
  addedCity,
  changed,
  cityLog,
  cityNow,
  linkTo,
  mark,
  newRelation,
  refused,
  sendChange,
} from './fixtures/new-city.ts';
import { unitCount } from './fixtures/own-city.ts';
import { listAll, rootVisitor, signedInResident } from './fixtures/people.ts';
import { remember } from './fixtures/secrets.ts';
import { card, inCatalog } from './fixtures/staff-work.ts';
import { removeSaved } from './fixtures/panel-renewal.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';

/**
 * stage3-new-city. One after another: an update is the only one on the platform, and a publication
 * that is held here keeps everybody else from publishing.
 */
test.describe.configure({ mode: 'serial', timeout: 180_000 });

let admin: Visitor;
let guest: Visitor;
const made: string[] = [];
const tags = { name: 'Тестове місто' };
/** What an update asked for. The log scan looks for it (G-5). */
const secretTags = { name: `Межа ${mark()}` };
remember('boundary name', secretTags.name);
const REVIEWED = { reviewed: true };
const fullData = () => firstEdition(randomInt(10_000_000, 2_000_000_000));
async function newCity(edition: Edition, other: Parameters<typeof serveData>[2] = { tags }) {
  const relation = newRelation();
  await serveData(relation, edition, other);
  const city = await addedCity(admin, relation);
  made.push(city.id);
  return { ...city, relation };
}
const releasesOf = (id: string) =>
  inGeo('SELECT id FROM map_release WHERE city_id = $1', [id]).then((rows) => rows.length);
const isPublic = async (id: string) =>
  (await listAll<City>(guest, '/cities')).some((city) => city.id === id);
/** Residents learn nothing of it. */
async function expectClosed(id: string) {
  expect(await cityNow(admin, id)).toMatchObject({ enabled: false, awaitsOpening: true });
  expect(await isPublic(id)).toBe(false);
  await guest.get(`/cities/${id}/districts`, 404);
  const answer = await requestSearch(guest.api, 'Центральна', { cityId: id });
  const { items = [] } = (await answer.json()) as { items?: unknown[] };
  expect(items).toEqual([]);
}

/** A session that keeps others waiting until it ends. */
let holder: pg.Client | undefined;
async function hold(statement: string): Promise<void> {
  holder = new pg.Client({ connectionString: stackEnv().GEO_DATABASE_URL });
  // The database may end the session before the test does.
  holder.on('error', () => undefined);
  await holder.connect();
  await holder.query(`BEGIN; SET LOCAL lock_timeout = '10s';
    SET LOCAL idle_in_transaction_session_timeout = '90s'; ${statement}`);
}
async function letGo(): Promise<void> {
  const client = holder;
  holder = undefined;
  await client?.end();
}
async function expectBusy(id: string, over: Parameters<typeof sendChange>[2]) {
  const [before, log] = [await cityNow(admin, id), await cityLog(id)];
  const asked = Date.now();
  const answer = await sendChange(admin, id, over, 503);
  expect(Date.now() - asked).toBeLessThan(4_000);
  expect(await answer.json()).toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
  expect(await cityNow(admin, id)).toEqual(before);
  expect(await cityLog(id)).toEqual(log);
}

test.beforeAll(async () => {
  [admin, guest] = await Promise.all([rootVisitor('adminPanel'), Visitor.open()]);
});
test.afterEach(letGo);
test.afterAll(async () => {
  for (const id of made) {
    const { update } = await readUpdate(admin, id);
    if (update) await cancel(admin, id, update.id);
    await inGeo(`UPDATE city SET status = 'DISABLED' WHERE id = $1`, [id]);
    await removeSaved(id);
  }
});

test('stage3-new-city AC-05 AC-07 (before the first map) ADM-01 ADM-10 D-04: the source changes only between updates', async () => {
  const edition = fullData();
  const city = await newCity(edition, { tags: secretTags });
  const { id } = city;
  let source = { boundary: String(city.relation), districtLevel: 10 };
  /** To another relation, which answers with the same data. */
  const another = async (isHeld = false) => {
    const relation = newRelation();
    await serveData(relation, edition, { tags: secretTags, isHeld });
    return { boundary: linkTo(relation), districtLevel: 9 };
  };
  const stored = ({ boundary, districtLevel }: typeof source) => ({
    ...{ relationId: Number(boundary.split('/').at(-1)), districtLevel },
  });
  const change = async () => {
    const next = await another();
    const after = await changed(admin, id, { source: next });
    expect(after.source).toEqual(stored(next));
    const last = (await cityLog(id)).at(-1);
    expect(last).toMatchObject({
      ...{ action: 'updated', old_value: { source: stored(source) } },
      new_value: { source: stored(next) },
    });
    source = next;
    expect((await readUpdate(admin, id)).update).toBeUndefined();
  };
  /** Nothing but the name goes through, with the stored source sent again. */
  const onlyName = async (states: RegExp) => {
    await refused(admin, id, { source: await another() }, 'mapUpdate');
    await refused(admin, id, { enabled: true }, 'enabled');
    const name = { uk: `Назва ${mark()}`, en: `Name ${mark()}` };
    expect(await changed(admin, id, { name, source })).toMatchObject({
      ...{ name, source: stored(source), awaitsOpening: true },
    });
    expect((await readUpdate(admin, id)).update?.state).toMatch(states);
  };
  await refused(admin, id, { enabled: true }, 'enabled');
  await change();

  await serveData(stored(source).relationId, edition, { tags: secretTags, isHeld: true });
  const { update } = await start(admin, id);
  await onlyName(/^(QUEUED|PREPARING)$/);
  await serveData(stored(source).relationId, edition, { tags: secretTags });
  const ready = await ended(admin, id);
  expect(ready).toMatchObject({ id: update!.id, state: 'READY' });
  expect(ready.report?.sourceName?.uk).toBe(secretTags.name);
  await onlyName(/^READY$/);

  const gone = async (updateId: string) => {
    await change();
    await publish(admin, id, updateId, REVIEWED, 404);
  };
  await cancel(admin, id, update!.id, 200);
  await gone(update!.id);
  for (const [state, past] of [
    ['EXPIRED', `finished_at = finished_at - interval '7 days'`],
    ['OUT_OF_DATE', 'data_version = 0'],
  ] as const) {
    const [updateId] = await report(admin, id);
    await inGeo(`UPDATE osm_import.map_update SET ${past} WHERE city_id = $1`, [id]);
    expect((await readUpdate(admin, id)).update?.state).toBe(state);
    await gone(updateId);
  }

  // G-1: an update that is being started at this moment.
  await hold(`SELECT pg_advisory_xact_lock(hashtext('map-update'))`);
  await expectBusy(id, { source: await another() });
  await changed(admin, id, { name: { uk: `Назва ${mark()}`, en: `Name ${mark()}` }, source });
  await letGo();
  await change();
  expect(await releasesOf(id)).toBe(0);
});

test('stage3-new-city AC-06 (nothing to publish) ADM-01 D-07: a city without districts or objects publishes nothing', async () => {
  const edition = fullData();
  // The stand-in knows a district by its list of buildings, an empty one too.
  const buildings = Object.fromEntries(edition.districts.map((it) => [it.id, []]));
  const empty = { streets: [], areas: [], buildings };
  const cases: [Edition, string][] = [
    [{ ...empty, districts: [] }, 'NO_DISTRICTS'],
    [{ ...empty, districts: edition.districts }, 'NO_OBJECTS'],
  ];
  for (const [data, code] of cases) {
    const { id } = await newCity(data);
    await start(admin, id);
    expect(await ended(admin, id)).toMatchObject({ state: 'FAILED', failure: { code } });
    expect(await releasesOf(id)).toBe(0);
    const rows = await inGeo<{ boundary: unknown; districts: number }>(
      `SELECT boundary, (SELECT count(*)::int FROM district WHERE city_id = $1) AS districts
       FROM city WHERE id = $1`,
      [id],
    );
    expect(rows).toEqual([{ boundary: null, districts: 0 }]);
    await expectClosed(id);
  }
});

let opened: string;
test('stage3-new-city AC-06 AC-07 AC-05 (after the first map) ADM-01 D-05 D-06: the first map, and no opening while it is published', async () => {
  const edition = fullData();
  const { id, relation } = await newCity(edition, {});
  const [unnamed, nameless] = await report(admin, id);
  expect(nameless.sourceName).toBeNull();
  await cancel(admin, id, unnamed, 200);

  await serveData(relation, edition, { tags });
  const [updateId, found] = await report(admin, id);
  expect(found.sourceName).toEqual({ uk: tags.name, en: tags.name });
  expect(found).not.toHaveProperty('mapPublishedAt');
  expect(found.districts.map(({ marks }) => marks)).toEqual([['NEW'], ['NEW']]);
  expect(found.objects.reduce((sum, { added }) => sum + added, 0)).toBeGreaterThan(20);
  for (const { now, added, after, changed: other, hidden } of found.objects) {
    expect([now, other, hidden, after]).toEqual([0, 0, 0, added]);
  }
  const waiting = async () => (await readUpdate(admin, id)).update;
  expect((await waiting())?.warnings).toEqual([{ kind: 'FIRST_MAP' }]);
  for (const body of [{}, { reviewed: false }]) await publish(admin, id, updateId, body, 409);
  expect((await waiting())?.state).toBe('READY');
  await refused(admin, id, { enabled: true }, 'enabled');

  await hold('LOCK TABLE map_release IN EXCLUSIVE MODE');
  await publish(admin, id, updateId, REVIEWED, 202);
  await expect
    .poll(
      () =>
        inGeo(
          `SELECT 1 FROM pg_stat_activity a JOIN pg_locks l ON l.pid = a.pid
           WHERE a.application_name = $1 AND l.relation = 'map_release'::regclass
             AND NOT l.granted`,
          [`map-update-${updateId}`],
        ).then((rows) => rows.length),
      { timeout: 60_000, intervals: [200] },
    )
    .toBe(1);
  const before = await cityNow(admin, id);
  await expectBusy(id, { enabled: true });
  await letGo();
  expect(await ended(admin, id)).toMatchObject({ id: updateId, state: 'PUBLISHED', notDrawn: 0 });

  await expectClosed(id);
  // stage3-boundary-page AC-03 (a city that is not open) ADM-02
  await expectFiles(await readDraft(admin, { path: pathOf(id) }), id);
  expect(await cityNow(admin, id)).toEqual({ ...before, hasMap: true });
  expect((await cityLog(id)).map(({ action }) => action)).toEqual(['created', 'MAP_PUBLISHED']);
  const other = { boundary: String(newRelation()), districtLevel: 10 };
  await refused(admin, id, { source: other }, 'source');
  const name = { uk: `Озерне ${mark()}`, en: `Lakeside ${mark()}` };
  await changed(admin, id, { name, source: { boundary: String(relation), districtLevel: 10 } });
  opened = id;
});

test('stage3-new-city AC-08 AC-07 (after the publication) ADM-01 ADM-06 ADM-10 D-01: the opened city takes its first complaint', async () => {
  const id = opened;
  const closed = await cityNow(admin, id);
  const open = await changed(admin, id, { enabled: true });
  expect(open).toEqual({
    ...{ ...closed, enabled: true, awaitsOpening: false, version: closed.version + 1 },
  });
  expect(await isPublic(id)).toBe(true);
  const { name, timezone, defaultLanguage, source } = closed;
  const values = { name, timezone, defaultLanguage, source };
  const rows = (await cityLog(id)).filter(({ action }) => action === 'opened');
  expect(rows).toEqual([
    expect.objectContaining({
      old_value: { ...values, enabled: false },
      new_value: { ...values, enabled: true },
    }),
  ]);

  await expect.poll(() => unitCount(id), { timeout: 30_000 }).toBe(10);
  const { visitor: author } = await signedInResident();
  const categoryId = await categoryIn(author, id);
  const objectId = await houseOf(id, '1');
  const [house] = await inGeo<{ district_id: string }>(
    'SELECT district_id FROM geo_object WHERE id = $1',
    [objectId],
  );
  const mediaIds = [await photoInCity(author, id, await photo('png', 80, 60))];
  const complaint = await submitted(author, { objectId, categoryId, mediaIds });
  const { rows: main } = await inCatalog((catalog) =>
    catalog.query<{ id: string }>(
      `SELECT u.id FROM unit u JOIN category c USING (department_id)
       WHERE c.id = $1 AND u.district_id = $2`,
      [categoryId, house?.district_id],
    ),
  );
  expect(main).toHaveLength(1);
  const shown: StaffComplaint = await card({ visitor: await rootVisitor() }, complaint.id);
  expect(shown).toMatchObject({ unit: { id: main[0]!.id }, districtId: house!.district_id });

  const disabled: AdminCity = await changed(admin, id, { enabled: false });
  expect(disabled).toMatchObject({ enabled: false, awaitsOpening: false });
  // And it is enabled as any other city.
  await changed(admin, id, { enabled: true });
  const actions = (await cityLog(id)).slice(-2).map(({ action }) => action);
  expect(actions).toEqual(['disabled', 'enabled']);
});
