import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { cp, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { MAP_UPDATES } from '../stack/env.ts';
import { pathOf as draftPathOf } from './fixtures/boundary-city.ts';
import { border, confirm, publicationEnded, seen } from './fixtures/boundary-publish.ts';
import { expectWaits, follow, rowOf } from './fixtures/district-follow.ts';
import { districtOf, districtsOf, keep, releaseOfBorders } from './fixtures/kept-district.ts';
import {
  houseOf,
  inGeo,
  readUpdate,
  report,
  requests,
  serveData,
  type Edition,
} from './fixtures/map-update.ts';
import { requestSearch } from './fixtures/map.ts';
import { changed, cityLog } from './fixtures/new-city.ts';
import {
  age,
  filesOf,
  newestOf,
  outdatedIds,
  renew,
  savedOf,
  unage,
  untilSaved,
} from './fixtures/panel-renewal.ts';
import { rootVisitor } from './fixtures/people.ts';
import { expect, test } from './fixtures/test.ts';
import type { Visitor } from './fixtures/visitor.ts';
import { closeAll, fullData, newMapCity, publishMap } from './fixtures/waiting-city.ts';

/** stage3-edited-borders AC-06. Its command renews every outdated city of the panel. */
test.describe.configure({ mode: 'serial', timeout: 240_000 });
const EAST = 'Східний район';
const made: string[] = [];
let admin: Visitor;
let root: Visitor;
let cityId: string;
let relation: number;
const edition = fullData();

test.beforeAll(async () => {
  [admin, root] = await Promise.all([rootVisitor('adminPanel'), rootVisitor()]);
  expect(await outdatedIds()).toEqual([]);
  ({ id: cityId, relation } = await newMapCity(admin, made, edition));
  await publishMap(admin, cityId);
  await untilSaved(cityId);
  // Search is for open cities only.
  await changed(admin, cityId, { enabled: true });
  await expect.poll(searchStatus, { timeout: 30_000, intervals: [300] }).toBe(200);
  await keep((await districtOf(cityId, EAST)).id, [350, 800]);
});
test.afterAll(async () => {
  for (const id of made) await unage(id);
  await closeAll(admin, made);
});
const searchStatus = async () =>
  (await requestSearch(root.api, 'Центральна 3', { cityId })).status();
const dataOf = async () =>
  (
    await inGeo<{ data_release_id: string | null }>(
      'SELECT data_release_id FROM map_release WHERE city_id = $1 ORDER BY published_at DESC LIMIT 1',
      [cityId],
    )
  )[0]!.data_release_id;
const markOf = async () =>
  JSON.parse((await filesOf(savedOf(cityId)))['release.json']!) as Record<string, string>;

test('stage3-edited-borders AC-06 (report and renewal) ADM-02 ADM-04 G-3: after a release of borders the city is renewed from its saved data', async () => {
  await report(admin, cityId);
  expect((await readUpdate(admin, cityId)).update?.state).toBe('READY');
  const east = await districtOf(cityId, EAST);
  for (const round of [1, 2]) {
    const old = await newestOf(cityId);
    const borders = await releaseOfBorders(cityId);
    expect(await dataOf()).toBe(old.id);
    expect((await readUpdate(admin, cityId)).update?.state).toBe('OUT_OF_DATE');
    await age(cityId);
    expect(await outdatedIds()).toEqual([cityId]);
    const asked = (await requests()).length;
    const { code, output } = await renew();
    expect(code, output).toBe(0);
    expect(output, `round ${round}`).toContain(
      'Cities added in the panel: 1 updated, 0 not updated',
    );
    expect((await requests()).length).toBe(asked);

    const fresh = await newestOf(cityId);
    expect(fresh.id).not.toBe(borders);
    expect([fresh.update_id, fresh.data_date]).toEqual([old.update_id, old.data_date]);
    expect(await dataOf()).toBeNull();
    expect(await markOf()).toEqual({ cityId, releaseId: fresh.id });
    expect(await outdatedIds()).toEqual([]);
    expect(await searchStatus()).toBe(200);
    expect(await districtOf(cityId, EAST)).toEqual(east);
  }
});

test('stage3-edited-borders AC-06 (the move of a download) ADM-04 G-3: a download that a release of borders overtook is still saved', async () => {
  const data = await newestOf(cityId);
  await releaseOfBorders(cityId);
  // Complete before the import process can see it.
  const place = await mkdtemp(`${tmpdir()}/msrp-kept-`);
  const work = new URL(`${randomUUID()}/`, MAP_UPDATES);
  await cp(savedOf(cityId), `${place}/download`, { recursive: true });
  await writeFile(`${place}/download/extra.json`, '{}');
  await writeFile(`${place}/download/release.json`, JSON.stringify({ cityId, releaseId: data.id }));
  await rename(`${place}/download`, work);
  await rm(place, { recursive: true });
  await expect.poll(() => existsSync(work), { timeout: 30_000, intervals: [200] }).toBe(false);
  expect((await filesOf(savedOf(cityId)))['extra.json']).toBe('{}');
  expect(await markOf()).toEqual({ cityId, releaseId: data.id });
});

test('stage3-boundary-publish AC-08 ADM-02 ADM-04 D-09 G-5: borders published from drafts stay in a renewal and in a later map update', async () => {
  const rows = await inGeo<{ id: string }>(
    `SELECT id FROM district WHERE city_id = $1 AND status = 'ACTIVE' ORDER BY ST_XMin(boundary)`,
    [cityId],
  );
  const city = { id: cityId, path: draftPathOf(cityId), districts: rows.map(({ id }) => id) };
  const [west] = city.districts;
  // The case before left a release of borders, which names the one with the data.
  const dataId = await dataOf();
  expect(dataId).not.toBeNull();
  const mark = await markOf();
  const publishAt = async (x: number) => {
    const { wanted, changes } = await seen(admin, city, border(city, x));
    expect(changes).toMatchObject({ outside: { total: 0 }, emptiedDistrictIds: [] });
    await confirm(admin, city, wanted);
    expect(await publicationEnded(admin, city)).toMatchObject({ state: 'PUBLISHED' });
    return changes.moved.total;
  };
  // House 41 is the first of East, and the second border takes it into West.
  await publishAt(400);
  expect(await dataOf()).toBe(dataId);
  await age(cityId);
  const outdated = await newestOf(cityId);
  const house = await houseOf(cityId, '41');
  const placeOf = async () =>
    (
      await inGeo<{ district_id: string }>('SELECT district_id FROM geo_object WHERE id = $1', [
        house,
      ])
    )[0]!.district_id;
  expect(await placeOf()).not.toBe(west);
  expect(await publishAt(560)).toBeGreaterThan(0);
  expect(await placeOf()).toBe(west);
  const second = await newestOf(cityId);
  expect(second.id).not.toBe(outdated.id);
  // Still the release with the data, not the first one of borders, and still outdated.
  expect([await dataOf(), second.data_version]).toEqual([dataId, 1]);
  expect(await markOf()).toEqual(mark);
  expect(await outdatedIds()).toEqual([cityId]);
  const published = await districtsOf(cityId);
  const shapes = published.map(({ id, name, outline, edited }) => ({ id, name, outline, edited }));
  expect(shapes.every(({ edited }) => edited)).toBe(true);
  const unchanged = async () => {
    const now = await districtsOf(cityId);
    expect(now.map(({ id, name, outline, edited }) => ({ id, name, outline, edited }))).toEqual(
      shapes,
    );
    expect(await placeOf()).toBe(west);
    expect(await searchStatus()).toBe(200);
  };

  const asked = (await requests()).length;
  const { code, output } = await renew();
  expect(code, output).toBe(0);
  expect(output).toContain('Cities added in the panel: 1 updated, 0 not updated');
  expect((await requests()).length).toBe(asked);
  expect(await outdatedIds()).toEqual([]);
  await unchanged();

  // Without house 8, so there is something to publish.
  const buildings = Object.entries(edition.buildings).map(([id, list]) => [
    id,
    list.filter((it) => it.tags?.['addr:housenumber'] !== '8'),
  ]);
  await serveData(relation, {
    ...edition,
    buildings: Object.fromEntries(buildings) as Edition['buildings'],
  });
  await publishMap(admin, cityId);
  expect(await dataOf()).toBeNull();
  await unchanged();
});

test('stage3-district-follow AC-07 (the renewal) ADM-04 ADM-10 D-01 G-3: a renewal after a new version keeps a district that waits to follow OpenStreetMap', async () => {
  // The import process moves the data of the map that was published last.
  await untilSaved(cityId);
  const { id } = await districtOf(cityId, EAST);
  await follow(admin, cityId, id);
  const [east, log] = [await rowOf(cityId, id), await cityLog(cityId)];
  const old = await newestOf(cityId);
  await age(cityId);
  const asked = (await requests()).length;
  const { code, output } = await renew();
  expect(code, output).toBe(0);
  expect(output).toContain('Cities added in the panel: 1 updated, 0 not updated');
  expect((await requests()).length).toBe(asked);
  expect((await newestOf(cityId)).id).not.toBe(old.id);
  expect(await rowOf(cityId, id)).toEqual(east);
  await expectWaits(admin, cityId, id, true);
  expect(await cityLog(cityId)).toEqual(log);
});
