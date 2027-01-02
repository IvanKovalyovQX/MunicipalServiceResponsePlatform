import type { MapReport } from '@msrp/contracts';
import type { OsmElement } from 'geo-service/map-import/domain/osm';
import { photo } from 'media-service/test-files';
import { categoryIn, photoInCity, submitted } from './fixtures/complaints.ts';
import {
  altered,
  EAST,
  expectWaits,
  FAR_EAST,
  follow,
  followedCity,
  houseNow,
  rowOf,
  rowsOf,
  WEST,
  withHouse,
  type FollowedCity,
} from './fixtures/district-follow.ts';
import { changed, withDistricts } from './fixtures/kept-district.ts';
import {
  building,
  cancel,
  effectsOf,
  ended,
  liveRows,
  publish,
  readUpdate,
  report,
  start,
} from './fixtures/map-update.ts';
import { unitCount } from './fixtures/own-city.ts';
import { rootVisitor, unitsOf } from './fixtures/people.ts';
import { authors } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import type { Visitor } from './fixtures/visitor.ts';

/**
 * stage3-district-follow AC-06: what OpenStreetMap does to an edited district that no update could
 * get past, and the way out. One map update runs at a time.
 */
test.describe.configure({ mode: 'serial', timeout: 240_000 });

let admin: Visitor;
const cities: FollowedCity[] = [];
test.beforeAll(async () => {
  admin = await rootVisitor('adminPanel');
});
test.afterAll(async () => {
  for (const city of cities) {
    const { update } = await readUpdate(admin, city.id);
    if (update) await cancel(admin, city.id, update.id);
    await city.close();
  }
});
async function newCity(...given: Parameters<typeof followedCity>): Promise<FollowedCity> {
  const city = await followedCity(...given);
  cities.push(city);
  await expect.poll(async () => (await readUpdate(admin, city.id)).processAnswers).toBe(true);
  return city;
}
/** An update that ends without a report, and changes nothing. */
async function fails(cityId: string, code: string, ...names: readonly string[]): Promise<void> {
  const before = await liveRows(cityId);
  await start(admin, cityId);
  const { state, failure } = await ended(admin, cityId);
  expect([state, failure?.code]).toEqual(['FAILED', code]);
  if (names.length > 0) expect(failure?.districts?.map(({ uk }) => uk)).toEqual(names);
  expect(await liveRows(cityId)).toEqual(before);
}
async function published(cityId: string): Promise<MapReport> {
  const [updateId, found] = await report(admin, cityId);
  await publish(admin, cityId, updateId, { reviewed: true }, 202);
  expect(await ended(admin, cityId)).toMatchObject({ id: updateId, state: 'PUBLISHED' });
  return found;
}
const withBuildings = (
  city: FollowedCity,
  buildings: Readonly<Record<string, OsmElement[]>>,
): FollowedCity['osm'] => ({
  ...city.osm,
  buildings: { ...city.osm.buildings, ...buildings },
});
const withoutEast = (city: FollowedCity) => ({
  ...withDistricts(
    city.osm,
    city.osm.districts.filter((it) => it.id === city.west),
  ),
  buildings: { [city.west]: [city.houses.w1] },
});

let first: FollowedCity;
test('stage3-district-follow AC-06 (c, e) AC-08 (withdrawn, cancelled, failed) ADM-04 ADM-11 G-4 G-7: a border that gets no answer is not asked about, and a district without buildings is still refused', async () => {
  first = await newCity();
  const { id, eastId, relation, east, houses, osm } = first;
  const silent = { borders: [{ eastOf: FAR_EAST, failure: { status: 500, body: 'no' } }] };
  await first.answer(osm, silent);
  await fails(id, 'SOURCE_UNAVAILABLE');
  await follow(admin, id, eastId);
  const [updateId] = await report(admin, id);
  await cancel(admin, id, updateId, 200);
  await expectWaits(admin, id, eastId, true);

  // The border of West gives no house that East could take.
  const empty = withBuildings(first, { [east]: [], [relation]: [houses.w1, houses.h1] });
  const h2 = { borders: [{ eastOf: FAR_EAST, elements: [houses.h2] }] };
  await first.answer(empty, h2);
  await fails(id, 'DISTRICT_EMPTIED', EAST.uk);
  await expectWaits(admin, id, eastId, true);
  await follow(admin, id, eastId, false);
  await first.answer(withHouse(first, empty, '1'), h2);
  const found = await published(id);
  expect(found.districts.filter((it) => it.follows)).toEqual([]);
  expect(await rowOf(id, eastId)).toMatchObject({ name: EAST, from: 500, to: 800 });
  await expectWaits(admin, id, eastId, false);
});

test('stage3-district-follow AC-06 (f) ADM-04 G-7: two edited districts whose names OpenStreetMap moved follow it together', async () => {
  const { id, west, east, westId, eastId, osm } = first;
  const other = { uk: 'Новий захід', en: 'New West' };
  await first.answer(altered(altered(osm, west, other), east, WEST));
  await follow(admin, id, eastId);
  await fails(id, 'DISTRICT_NAME_TAKEN', WEST.uk);
  await follow(admin, id, westId);
  await published(id);
  expect(await rowOf(id, westId)).toMatchObject({ name: other, to: 400, edited_at: null });
  expect(await rowOf(id, eastId)).toMatchObject({ name: WEST, from: 400, edited_at: null });
});

test('stage3-district-follow AC-06 (a) ADM-04 ADM-11 G-7 G-8: a district that OpenStreetMap does not have goes only with the tick', async () => {
  const city = await newCity();
  const { id, eastId } = city;
  await expect.poll(() => unitCount(id), { timeout: 30_000 }).toBe(10);
  const h2 = await houseNow(id, 'С2');
  const [author] = await authors(1);
  await submitted(author!, {
    ...{ objectId: h2.id, categoryId: await categoryIn(author!, id) },
    mediaIds: [await photoInCity(author!, id, await photo('png', 80, 60))],
  });
  await city.answer(withoutEast(city), { borders: [{ eastOf: FAR_EAST, elements: [] }] });
  await fails(id, 'DISTRICT_EMPTIED', EAST.uk);

  await follow(admin, id, eastId);
  const [updateId, found] = await report(admin, id);
  expect(found.districts.find((it) => it.follows)).toMatchObject({
    ...{ name: EAST, marks: ['DISAPPEARING'] },
  });
  const { update } = await readUpdate(admin, id);
  for (const kind of ['FOLLOWS_OSM', 'DISTRICT_DISAPPEARS']) {
    expect(update?.warnings).toContainEqual({ kind, district: EAST });
  }
  expect((await effectsOf(admin, id, updateId)).districts).toEqual([
    { name: EAST, openComplaints: 1 },
  ]);
  const before = await liveRows(id);
  await publish(admin, id, updateId, {}, 409);
  expect(await liveRows(id)).toEqual(before);
  await publish(admin, id, updateId, { reviewed: true }, 202);
  expect((await ended(admin, id)).state).toBe('PUBLISHED');
  expect((await rowOf(id, eastId)).status).toBe('HIDDEN');
  expect((await houseNow(id, 'С2')).status).toBe('HIDDEN');
  // Residents and new staff get only active units.
  await expect.poll(() => unitCount(id), { timeout: 30_000 }).toBe(5);
  expect((await unitsOf(id)).map((it) => it.districtId)).not.toContain(eastId);
});

test('stage3-district-follow AC-06 (d) ADM-04 G-8: a new district over most of the same ground takes its place', async () => {
  const city = await newCity();
  const { id, west, east, eastId, freeId, osm, houses } = city;
  await expect.poll(() => unitCount(id), { timeout: 30_000 }).toBe(10);
  const units = (await unitsOf(id)).map((it) => it.id).toSorted();
  const newId = freeId + 60;
  const other = { uk: 'Лівобережний район', en: 'Left Bank District' };
  const data = altered(osm, east, { newId, ...other });
  await city.answer({
    ...data,
    buildings: { [west]: [houses.w1], [newId]: [houses.h1, houses.h3, houses.h2] },
  });
  await follow(admin, id, eastId);
  const found = await published(id);
  expect(found.districts.find((it) => it.follows)).toMatchObject({
    ...{ name: other, oldName: EAST, marks: expect.arrayContaining(['RENAMED']) },
  });
  expect(await rowsOf(id)).toHaveLength(2);
  expect(await rowOf(id, eastId)).toMatchObject({
    ...{ name: other, status: 'ACTIVE', osm_id: newId, from: 400, to: 800, edited_at: null },
  });
  expect((await unitsOf(id)).map((it) => it.id).toSorted()).toEqual(units);
});

test('stage3-district-follow AC-06 (b) ADM-04 G-7: a name that OpenStreetMap gives to another district does not stop one that follows', async () => {
  const south = { uk: 'Південний район', en: 'South District' };
  let southOf = 0;
  const city = await newCity(({ first: data, east, freeId }) => {
    southOf = freeId + 70;
    const district = changed(data, east, { newId: southOf, strip: [800, 1_200], ...south });
    return {
      ...withDistricts(data, [district]),
      buildings: { [southOf]: [building(freeId + 71, 'П1', 1_000, 100)] },
    };
  });
  const { id, east, eastId, osm } = city;
  const southId = (await rowsOf(id)).find((it) => it.name.uk === south.uk)!.id;
  const other = { uk: 'Новий схід', en: 'New East' };
  await city.answer(altered(altered(osm, southOf, EAST), east, other));
  await fails(id, 'DISTRICT_NAME_TAKEN', EAST.uk);
  await follow(admin, id, eastId);
  await published(id);
  expect(await rowOf(id, eastId)).toMatchObject({ name: other, from: 400, to: 800 });
  expect(await rowOf(id, southId)).toMatchObject({ name: EAST, from: 800, to: 1_200 });
});
