import type { MapReport } from '@msrp/contracts';
import { photo } from 'media-service/test-files';
import {
  editedOf,
  askedBorders,
  altered,
  EAST,
  expectWaits,
  follow,
  followedCity,
  followEntries,
  followPath,
  houseNow,
  markEdited,
  rowOf,
  WEST,
  withHouse,
  type FollowedCity,
} from './fixtures/district-follow.ts';
import { withDistricts } from './fixtures/kept-district.ts';
import { categoryIn, complaintRows, photoInCity, submitted } from './fixtures/complaints.ts';
import {
  cancel,
  ended,
  liveRows,
  publish,
  readUpdate,
  report,
  requests,
} from './fixtures/map-update.ts';
import { cityLog } from './fixtures/new-city.ts';
import { unitCount } from './fixtures/own-city.ts';
import { age, newestOf, releasesOf } from './fixtures/panel-renewal.ts';
import { rootVisitor, unitsOf } from './fixtures/people.ts';
import { authors, inCatalog, member, type Member } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import type { Visitor } from './fixtures/visitor.ts';

/** stage3-district-follow: a request and the imports. One map update runs at a time. */
test.describe.configure({ mode: 'serial', timeout: 240_000 });

let owner: Member;
let admin: Visitor;
const cities: FollowedCity[] = [];
test.beforeAll(async () => {
  owner = await member(await rootVisitor(), 'PLATFORM_ADMIN');
  admin = owner.visitor;
});
test.afterAll(async () => {
  for (const city of cities) {
    const { update } = await readUpdate(admin, city.id);
    if (update) await cancel(admin, city.id, update.id);
    await city.close();
  }
});
async function newCity(): Promise<FollowedCity> {
  const city = await followedCity();
  cities.push(city);
  await expect.poll(async () => (await readUpdate(admin, city.id)).processAnswers).toBe(true);
  return city;
}
const hidden = ({ objects }: MapReport) => objects.reduce((sum, it) => sum + it.hidden, 0);
const stateOf = async (cityId: string) => (await readUpdate(admin, cityId)).update?.state;
/** With the tick, which a report with warnings needs. */
async function published(cityId: string, updateId: string): Promise<void> {
  await publish(admin, cityId, updateId, { reviewed: true }, 202);
  expect(await ended(admin, cityId)).toMatchObject({ id: updateId, state: 'PUBLISHED' });
}
const routesOf = (districtId: string) =>
  inCatalog(
    async (catalog) =>
      (
        await catalog.query<{ category_id: string; unit_id: string }>(
          `SELECT category_id, unit_id FROM routing_rule WHERE district_id = $1
           ORDER BY category_id`,
          [districtId],
        )
      ).rows,
  );

test('stage3-district-follow AC-04 AC-09 (gone from OpenStreetMap) ADM-02 D-03 G-2 G-8: a report that waits goes out of date with a request and with its withdrawal, and only that of its city', async () => {
  const [city, other] = [await newCity(), await newCity()];
  const [theirs] = await report(admin, other.id);
  const { osm, west, houses, eastId, id } = city;
  const gone = {
    ...withDistricts(
      osm,
      osm.districts.filter((it) => it.id === west),
    ),
    buildings: { [west]: [houses.w1] },
  };
  await city.answer(gone);
  const [first, same] = await report(admin, id);
  expect(same.upToDate).toBe(true);
  expect(await editedOf(admin, id, eastId)).toMatchObject({
    ...{ osmGone: { dataDate: '2027-01-01T06:00:00.000Z' } },
  });

  const { version } = await rowOf(id, eastId);
  const stale = { follow: true, version: version + 1 };
  await admin.call('PUT', followPath(id, eastId), stale, 409);
  expect(await stateOf(id)).toBe('READY');
  const releases = await releasesOf(id);
  const outOfDate = async (updateId: string) => {
    expect((await readUpdate(admin, id)).update).toMatchObject({
      ...{ id: updateId, state: 'OUT_OF_DATE' },
    });
    await publish(admin, id, updateId, { reviewed: true }, 409);
    expect(await releasesOf(id)).toEqual(releases);
    expect(await stateOf(other.id)).toBe('READY');
  };
  await follow(admin, id, eastId);
  await outOfDate(first);
  const [second, waiting] = await report(admin, id);
  expect(waiting.districts.find((it) => it.name.uk === EAST.uk)).toMatchObject({
    ...{ marks: ['DISAPPEARING'], follows: true },
  });
  await follow(admin, id, eastId, false);
  await outOfDate(second);

  await city.answer(withHouse(city, osm, '1'));
  const [third, changes] = await report(admin, id);
  expect(changes.upToDate).toBe(false);
  await follow(admin, id, eastId);
  await outOfDate(third);
  expect((await readUpdate(admin, other.id)).update).toMatchObject({ id: theirs, state: 'READY' });
});

test('stage3-district-follow AC-05 AC-10 ADM-04 ADM-10 D-01 D-02 D-05 G-1 G-9: the next update from the panel takes the border and the name of OpenStreetMap', async () => {
  const city = await newCity();
  const { id, west, westId, eastId } = city;
  await expect.poll(() => unitCount(id), { timeout: 30_000 }).toBe(10);
  const [units, routes] = [await unitsOf(id), await routesOf(westId)];
  const unitIds = units.map((it) => it.id).toSorted();
  expect(routes.length).toBeGreaterThan(0);
  const [author] = await authors(1);
  const h1 = await houseNow(id, 'С1');
  expect(h1.district_id).toBe(westId);
  const complaint = await submitted(author!, {
    ...{ objectId: h1.id, categoryId: await categoryIn(author!, id) },
    mediaIds: [await photoInCity(author!, id, await photo('png', 80, 60))],
  });
  const complaintNow = () => complaintRows('SELECT * FROM complaint WHERE id = $1', [complaint.id]);
  const [work, east] = [await complaintNow(), await rowOf(id, eastId)];

  await follow(admin, id, westId);
  const renamed = { uk: 'Західний новий', en: 'West new' };
  const data = altered(city.osm, west, renamed);
  await city.answer(data);
  let from = (await requests()).length;
  const [first, found] = await report(admin, id);
  expect(await askedBorders(city, from)).toEqual({ west: 0, east: 1 });
  expect(hidden(found)).toBe(1);
  expect(found.districts.find((it) => it.follows)).toMatchObject({ name: renamed, oldName: WEST });
  const { update } = await readUpdate(admin, id);
  expect(update?.warnings).toContainEqual({ kind: 'FOLLOWS_OSM', district: WEST });
  const before = await liveRows(id);
  await publish(admin, id, first, {}, 409);
  expect(await liveRows(id)).toEqual(before);
  const old = await rowOf(id, westId);
  await published(id, first);

  expect(await rowOf(id, westId)).toMatchObject({
    ...{ name: renamed, status: 'ACTIVE', from: 0, to: 400 },
    ...{ osm_id: old.osm_id, edited_at: null, requested_at: null },
  });
  expect(await houseNow(id, 'С1')).toMatchObject({ id: h1.id, status: 'HIDDEN' });
  expect(await complaintNow()).toEqual(work);
  expect(await houseNow(id, 'С3')).toMatchObject({ district_id: eastId, status: 'ACTIVE' });
  expect(await rowOf(id, eastId)).toEqual(east);
  // The catalog reads the new name within a second.
  const nameInCatalog = async () =>
    (await unitsOf(id)).filter((it) => it.districtId === westId).map((it) => it.name.uk);
  await expect
    .poll(async () => (await nameInCatalog()).every((it) => it.includes(renamed.uk)), {
      timeout: 30_000,
    })
    .toBe(true);
  expect((await unitsOf(id)).map((it) => it.id).toSorted()).toEqual(unitIds);
  expect(await routesOf(westId)).toEqual(routes);

  await follow(admin, id, eastId);
  await follow(admin, id, eastId, false);
  await follow(admin, id, eastId);
  const { version } = await rowOf(id, eastId);
  const body = { follow: false, version: version - 1 };
  await admin.call('PUT', followPath(id, eastId), body, 409);
  from = (await requests()).length;
  const [second] = await report(admin, id);
  expect(await askedBorders(city, from)).toEqual({ west: 0, east: 0 });
  await published(id, second);
  expect(await rowOf(id, eastId)).toMatchObject({
    ...{ name: EAST, from: 400, to: 800, edited_at: null, requested_at: null },
  });
  expect(await houseNow(id, 'С1')).toEqual({ id: h1.id, district_id: eastId, status: 'ACTIVE' });

  const entries = (await followEntries(id)).filter((it) =>
    JSON.stringify(it.new_value).includes(eastId),
  );
  expect(entries.map((it) => [it.actor_id, it.action])).toEqual(
    ['REQUESTED', 'WITHDRAWN', 'REQUESTED'].map((it) => [owner.id, `DISTRICT_FOLLOW_${it}`]),
  );
  const publications = (await cityLog(id)).filter((it) => it.action === 'MAP_PUBLISHED');
  const followed = (districtId: string, name: object, editedAt: Date) => [
    { districtId, name, manuallyEditedAt: editedAt.toISOString() },
  ];
  expect(publications.map((it) => it.new_value)).toEqual([
    expect.objectContaining({ followedDistricts: followed(westId, WEST, old.edited_at!) }),
    expect.objectContaining({ followedDistricts: followed(eastId, EAST, east.edited_at!) }),
  ]);
  expect(JSON.stringify(await cityLog(id))).not.toMatch(/coordinates|@/);

  // The border and the name are already those of OpenStreetMap, but the mark has to go.
  await markEdited(westId);
  await follow(admin, id, westId);
  const [third, equal] = await report(admin, id);
  expect([equal.upToDate, hidden(equal)]).toEqual([false, 0]);
  expect(equal.districts.find((it) => it.follows)).toMatchObject({ name: renamed, marks: [] });
  await published(id, third);
  expect(await rowOf(id, westId)).toMatchObject({
    ...{ name: renamed, from: 0, to: 400, edited_at: null, requested_at: null },
  });
});

test('stage3-district-follow AC-07 (the command) ADM-04 ADM-10 D-01 G-3: an import that an operator starts keeps the border, and the district goes on waiting', async () => {
  const city = await newCity();
  const { id, eastId } = city;
  await follow(admin, id, eastId);
  const [east, log] = [await rowOf(id, eastId), await cityLog(id)];
  await city.answer(altered(city.osm, city.east, { uk: 'Східний новий', en: 'East new' }));
  for (const flags of [
    ['--publish'],
    ['--publish', '--refresh'],
    ['--publish', '--if-missing'],
  ] as const) {
    if (flags[1] === '--if-missing') await age(id);
    const [from, old] = [(await requests()).length, await newestOf(id)];
    const { code, output } = await city.run(flags);
    expect(code, output).toBe(0);
    // Otherwise nothing was imported, and the rest proves nothing.
    expect((await newestOf(id)).id, flags.join(' ')).not.toBe(old.id);
    const { east: borders } = await askedBorders(city, from);
    if (flags[1] === '--refresh') expect(borders).toBe(1);
    expect(await rowOf(id, eastId)).toEqual(east);
    expect(await houseNow(id, 'С2')).toMatchObject({ district_id: eastId, status: 'ACTIVE' });
    await expectWaits(admin, id, eastId, true);
    expect(await cityLog(id)).toEqual(log);
  }
});
