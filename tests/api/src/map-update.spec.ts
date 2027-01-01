import { randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import type { MapReport } from '@msrp/contracts';
import type { OsmElement } from 'geo-service/map-import/domain/osm';
import { LOGS, MAP_UPDATES } from '../stack/env.ts';
import {
  box,
  cancel,
  ended,
  inGeo,
  liveRows,
  mapCity,
  pathOf,
  readUpdate,
  report,
  requests,
  stagedRows,
  start,
  type Edition,
  type MapCity,
} from './fixtures/map-update.ts';
import { ownCity, type OwnCity } from './fixtures/own-city.ts';
import { activeStaff, CITY_A, rootVisitor } from './fixtures/people.ts';
import { UNKNOWN } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import type { Visitor } from './fixtures/visitor.ts';

/**
 * One update runs at a time on the whole platform. Only this file starts any, one after another,
 * and only in cities of its own.
 */
test.describe.configure({ mode: 'serial', timeout: 90_000 });
let admin: Visitor;
let city: MapCity;
let second: OwnCity;

const withTags = (elements: readonly OsmElement[], id: number, tags: Record<string, string>) =>
  elements.map((it) => (it.id === id ? { ...it, tags: { ...it.tags, ...tags } } : it));
const building = (id: number, number: string, x: number, y: number): OsmElement => ({
  ...{ type: 'way', id, nodes: [0, 1, 2, 3, 0].map((corner) => id * 1000 + corner) },
  tags: { building: 'yes', 'addr:street': 'вулиця Центральна', 'addr:housenumber': number },
  geometry: box(x, y, 30, 18),
});
const districtOf = (id: number, uk: string, en: string, x: number, width: number): OsmElement => ({
  ...{ type: 'relation', id },
  tags: { boundary: 'administrative', name: uk, 'name:en': en },
  members: [{ type: 'way', role: 'outer', geometry: box(x, 0, width, 400) }],
});
const figures = (found: MapReport, type = 'BUILDING') =>
  found.objects.find((it) => it.type === type)!;
const marks = (found: MapReport) =>
  Object.fromEntries(found.districts.map((it) => [it.name.uk, it.marks]));

test.beforeAll(async () => {
  admin = await rootVisitor('adminPanel');
  city = await mapCity();
  second = await ownCity();
  await city.serve(city.first);
  await city.command(true);
  await inGeo('UPDATE city SET osm_relation_id = 1, osm_district_level = 7 WHERE id = $1', [
    second.id,
  ]);
  await expect.poll(async () => (await readUpdate(admin, city.id)).processAnswers).toBe(true);
});
test.afterAll(async () => {
  for (const id of [city.id, second.id]) {
    const { update } = await readUpdate(admin, id);
    if (update) await cancel(admin, id, update.id);
  }
  await Promise.all([city.close(), second.close()]);
});

test('stage3-map-prepare AC-01 (the source only) AC-08 ADM-01: a city without a source cannot be updated', async () => {
  const found = await readUpdate(admin, CITY_A);
  expect(found).toMatchObject({ cityId: CITY_A, hasSource: false, enabled: true });
  expect(found.update).toBeUndefined();
  const refused = await admin.post(pathOf(CITY_A), {}, 409);
  expect(await refused.json()).toMatchObject({ code: 'CONFLICT' });
  expect((await readUpdate(admin, CITY_A)).update).toBeUndefined();
  for (const answer of [
    await admin.get(pathOf(UNKNOWN), 404),
    await admin.post(pathOf(UNKNOWN), {}, 404),
  ]) {
    expect(await answer.json()).toMatchObject({ code: 'NOT_FOUND' });
  }
  const withoutHeader = await admin.call('POST', pathOf(city.id), {}, 403, { 'x-msrp-csrf': '' });
  expect(await withoutHeader.json()).toMatchObject({ code: 'CSRF_REJECTED' });
});

test('stage3-map-prepare AC-02 AC-06 (while it is prepared) AC-NFR-01 ADM-01: one update at a time, and cancel stops it', async () => {
  const before = await liveRows(city.id);
  await inGeo(`UPDATE city SET status = 'DISABLED' WHERE id = $1`, [city.id]);
  await city.serve(city.first, { isHeld: true });
  const asked = (await requests()).length;
  // Whatever an admin sends, the data comes from the source of the installation.
  const sent = Date.now();
  const first = await admin.post(pathOf(city.id), { url: 'http://127.0.0.1:1/', relation: 5 }, 202);
  expect(Date.now() - sent).toBeLessThan(5_000);
  const { update, hasSource, enabled } = (await first.json()) as Awaited<
    ReturnType<typeof readUpdate>
  >;
  expect({ hasSource, enabled }).toEqual({ hasSource: true, enabled: false });
  expect(update).toMatchObject({ startedByMe: true, waitingForImport: false });
  expect(['QUEUED', 'PREPARING']).toContain(update!.state);
  await expect.poll(async () => (await requests()).length).toBe(asked + 1);
  expect((await requests()).at(-1)).toMatchObject({ relation: city.relation, layer: 'districts' });

  for (const id of [city.id, second.id]) {
    expect(await (await admin.post(pathOf(id), {}, 409)).json()).toMatchObject({
      code: 'CONFLICT',
    });
  }
  const other = await readUpdate(admin, second.id);
  expect(other.runningElsewhere).toMatchObject({
    cityId: city.id,
    name: { en: `City ${city.name}` },
  });
  expect(other.update).toBeUndefined();
  const { visitor: colleague } = await activeStaff(admin, {
    ...{ role: 'PLATFORM_ADMIN', cityId: CITY_A },
  });
  const seen = await readUpdate(colleague, city.id);
  expect(seen.runningElsewhere).toBeUndefined();
  expect(seen.update).toMatchObject({ id: update!.id, startedByMe: false });

  await cancel(admin, city.id, UNKNOWN, 404);
  const cancelled = await cancel(admin, city.id, update!.id, 200);
  expect(await cancelled.json()).toMatchObject({ update: { state: 'CANCELLED' } });
  await expect
    .poll(async () => (await requests()).at(-1)?.isCutOff, { timeout: 10_000 })
    .toBe(true);
  await city.serve(city.first);
  const refused = await cancel(admin, city.id, update!.id, 409);
  expect(await refused.json()).toMatchObject({ code: 'CONFLICT' });
  expect((await requests()).length).toBe(asked + 1);

  expect((await readUpdate(admin, city.id)).enabled).toBe(false);
  await inGeo(`UPDATE city SET status = 'ACTIVE' WHERE id = $1`, [city.id]);
  expect(await liveRows(city.id)).toEqual(before);
});

test('stage3-map-prepare AC-04 (the same data) AC-02 ADM-01: nothing has changed, and the next start is open', async () => {
  const before = await liveRows(city.id);
  const [, found] = await report(admin, city.id);
  expect(found).toMatchObject({
    ...{ upToDate: true, movedObjects: 0, editedDistricts: 0 },
    dataDate: '2027-01-01T06:00:00.000Z',
    quality: {
      ...{ buildingsWithoutAddress: 2, objectsOutsideDistricts: 0, overlappingBuildings: 0 },
      overlappingDistricts: 0,
    },
  });
  expect(found.mapPublishedAt).toBe((await readUpdate(admin, city.id)).mapPublishedAt);
  const none = { added: 0, changed: 0, hidden: 0, returned: 0, keptAsEdited: 0 };
  expect(found.objects).toEqual([
    { type: 'BUILDING', now: 20, after: 20, ...none },
    { type: 'STREET_SEGMENT', now: 10, after: 10, ...none },
    { type: 'AREA', now: 3, after: 3, ...none },
  ]);
  expect(marks(found)).toEqual({ 'Західний район': [], 'Східний район': [] });
  expect(await liveRows(city.id)).toEqual(before);
});

test('stage3-map-prepare AC-04 (a new name and a new district) AC-02 ADM-04: both are marked', async () => {
  const north = city.freeId;
  await city.serve({
    ...city.first,
    districts: [
      ...withTags(city.first.districts, city.east, { 'name:en': 'Eastern District' }),
      districtOf(north, 'Північний район', 'North District', 800, 200),
    ],
    buildings: { ...city.first.buildings, [north]: [building(north + 1, '90', 850, 100)] },
  });
  const [id, found] = await report(admin, city.id);
  expect(found.upToDate).toBe(false);
  expect(marks(found)).toEqual({
    ...{ 'Західний район': [], 'Східний район': ['RENAMED'], 'Північний район': ['NEW'] },
  });
  expect(found.districts.find(({ marks: [mark] }) => mark === 'RENAMED')).toMatchObject({
    name: { uk: 'Східний район', en: 'Eastern District' },
    oldName: { uk: 'Східний район', en: 'East District' },
  });
  expect(figures(found)).toMatchObject({ now: 20, added: 1, hidden: 0, after: 21 });
  await cancel(admin, city.id, id, 200);
});

test('stage3-map-prepare AC-04 (a moved border) ADM-04: both districts are marked and the objects that move are counted', async () => {
  await city.serve({
    ...city.first,
    districts: [
      districtOf(city.west, 'Західний район', 'West District', 0, 250),
      districtOf(city.east, 'Східний район', 'East District', 250, 550),
    ],
  });
  const [id, found] = await report(admin, city.id);
  expect(marks(found)).toEqual({ 'Західний район': ['BOUNDARY'], 'Східний район': ['BOUNDARY'] });
  expect(found.movedObjects).toBeGreaterThanOrEqual(3);
  await cancel(admin, city.id, id, 200);
});

test('stage3-map-prepare AC-04 AC-07 (another import) ADM-04: a district that is gone, and a report out of date', async () => {
  await city.serve({
    ...city.first,
    buildings: { [city.west]: city.first.buildings[city.west]! },
    districts: city.first.districts.filter((it) => it.id !== city.east),
  });
  const [, found] = await report(admin, city.id);
  expect(marks(found)).toEqual({ 'Західний район': [], 'Східний район': ['DISAPPEARING'] });
  const east = found.districts.find(({ marks: [mark] }) => mark === 'DISAPPEARING');
  expect(east?.objects.find(({ type }) => type === 'BUILDING')).toMatchObject({
    ...{ now: 10, hidden: 10 },
  });
  expect((await readUpdate(admin, city.id)).update?.state).toBe('READY');

  await city.serve(city.first);
  await city.command(false);
  const { update } = await readUpdate(admin, city.id);
  expect(update).toMatchObject({ state: 'OUT_OF_DATE' });
  expect(update?.report).toBeUndefined();
  expect((await report(admin, city.id))[1].upToDate).toBe(true);
});

test('stage3-map-prepare AC-05 AC-NFR-01 D-05: a source that fails leaves nothing behind', async () => {
  const marker = `MARKER-${randomUUID()}`;
  const before = [await liveRows(city.id), await stagedRows(city.id)];
  const { first } = city;
  const broken: [string, Edition, object, object?][] = [
    ['SOURCE_UNAVAILABLE', first, { failure: { status: 500, body: marker } }],
    [
      'SOURCE_UNAVAILABLE',
      first,
      { failure: { status: 302, body: marker, location: `/moved/${marker}` } },
    ],
    ['NO_DISTRICTS', { ...first, districts: [] }, {}],
    [
      'DISTRICT_EMPTIED',
      { ...first, buildings: { ...first.buildings, [city.east]: [] } },
      {},
      { districts: [{ uk: 'Східний район', en: 'East District' }] },
    ],
  ];
  for (const [code, edition, other, more] of broken) {
    await city.serve(edition, other);
    await start(admin, city.id);
    const found = await ended(admin, city.id);
    expect(found).toMatchObject({ state: 'FAILED', failure: { code, ...more } });
    expect(JSON.stringify(found)).not.toContain(marker);
    await expect.poll(() => existsSync(new URL(found.id, MAP_UPDATES))).toBe(false);
    expect([await liveRows(city.id), await stagedRows(city.id)], code).toEqual(before);
  }
  expect((await requests()).filter(({ path }) => path.includes('moved'))).toEqual([]);

  // Streets that the data no longer has are a change like any other.
  await city.serve({ ...first, streets: [] });
  const [id, found] = await report(admin, city.id);
  expect(figures(found, 'STREET_SEGMENT')).toMatchObject({ now: 10, hidden: 10, after: 0 });
  expect(existsSync(new URL(id, MAP_UPDATES))).toBe(true);
  await cancel(admin, city.id, id, 200);

  for (const file of readdirSync(LOGS).filter((name) => name.endsWith('.log'))) {
    expect(readFileSync(new URL(file, LOGS), 'utf8').includes(marker), file).toBe(false);
  }
});

test('stage3-map-prepare AC-03 AC-02 AC-07 AC-08 AC-09 ADM-01: the report says what publishing then does', async () => {
  const { first, west } = city;
  const westBuildings = first.buildings[west]!;
  const numbered = (number: string) =>
    westBuildings.find((it) => it.tags?.['addr:housenumber'] === number)!.id;
  const edition: Edition = {
    ...first,
    buildings: {
      ...first.buildings,
      [west]: [
        ...withTags(westBuildings, numbered('1'), { 'addr:housenumber': '1А' }).filter(
          (it) => it.id !== numbered('8'),
        ),
        building(city.freeId + 50, '10', 300, 340),
      ],
    },
  };
  const objectOf = async (number: string) => {
    const [row] = await inGeo<{ id: string }>(
      `SELECT o.id FROM geo_object o JOIN district d ON d.id = o.district_id
       WHERE o.city_id = $1 AND o.type = 'BUILDING' AND o.address = $2`,
      [city.id, `вулиця Центральна, ${number}`],
    );
    return row!.id;
  };
  const [houseOne, hiddenOne, editedOne] = [
    await objectOf('1'),
    await objectOf('44'),
    await objectOf('45'),
  ];
  await inGeo(`UPDATE geo_object SET status = 'HIDDEN' WHERE id = $1`, [hiddenOne]);
  await inGeo(`UPDATE geo_object SET manually_edited_at = now(), address = 'Своя' WHERE id = $1`, [
    editedOne,
  ]);
  await city.serve(edition);
  const [id, found] = await report(admin, city.id);

  expect(figures(found)).toMatchObject({
    ...{ now: 19, added: 1, hidden: 1, returned: 1, after: 20, keptAsEdited: 1 },
  });
  expect(figures(found).changed).toBeGreaterThanOrEqual(1);
  for (const it of found.objects) {
    expect(it.after, it.type).toBe(it.now + it.added + it.returned - it.hidden);
  }
  const staged = await inGeo<{ update_id: string }>(
    'SELECT DISTINCT update_id FROM osm_import.object WHERE city_id = $1',
    [city.id],
  );
  expect(staged).toEqual([{ update_id: id }]);

  // A report that waits keeps its own city only.
  await admin.post(pathOf(city.id), {}, 409);
  const { update: other } = await start(admin, second.id);
  await cancel(admin, second.id, other!.id, 200);

  type Row = { id: string; status: string; row: string };
  const rows = async () =>
    new Map(
      (
        await inGeo<Row>(`SELECT id, status, o::text AS row FROM geo_object o WHERE city_id = $1`, [
          city.id,
        ])
      ).map((row) => [row.id, row]),
    );
  const before = await rows();
  const [source] = await inGeo(
    'SELECT osm_relation_id, osm_district_level FROM city WHERE id = $1',
    [city.id],
  );
  // The operator has another relation in the file, with the same data.
  await city.serve(edition, {}, city.relation + 1);
  await city.command(true, city.relation + 1);
  const after = await rows();

  const sum = (pick: (it: MapReport['objects'][number]) => number) =>
    found.objects.reduce((total, it) => total + pick(it), 0);
  const created = [...after.keys()].filter((key) => !before.has(key));
  const isHidden = (key: string) =>
    before.get(key)?.status === 'ACTIVE' && after.get(key)?.status === 'HIDDEN';
  const updated = [...before.keys()].filter(
    (key) => !isHidden(key) && after.get(key)?.row !== before.get(key)?.row,
  );
  expect(created).toHaveLength(sum((it) => it.added));
  expect([...before.keys()].filter(isHidden)).toHaveLength(sum((it) => it.hidden));
  expect(updated).toHaveLength(sum((it) => it.changed + it.returned));
  expect(after.get(editedOne)).toEqual(before.get(editedOne));
  expect(after.get(hiddenOne)?.status).toBe('ACTIVE');
  expect(await objectOf('1А')).toBe(houseOne);

  expect((await readUpdate(admin, city.id)).update?.state).toBe('OUT_OF_DATE');
  const stored = await inGeo('SELECT osm_relation_id, osm_district_level FROM city WHERE id = $1', [
    city.id,
  ]);
  expect(stored).toEqual([source]);
  expect(source).toEqual({ osm_relation_id: String(city.relation), osm_district_level: 7 });
});
