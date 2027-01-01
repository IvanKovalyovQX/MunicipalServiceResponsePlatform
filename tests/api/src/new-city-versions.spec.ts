import { randomUUID } from 'node:crypto';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import type { StaffAccount } from '@msrp/contracts';
import { photo } from 'media-service/test-files';
import { LOGS, stackEnv } from '../stack/env.ts';
import { query, submitted, photoInCity, categoryIn, complaintRows } from './fixtures/complaints.ts';
import { cityPages } from './fixtures/city-pages.ts';
import { requestSearch, search } from './fixtures/map.ts';
import {
  houseOf,
  inGeo,
  liveRows,
  mapCity,
  publish,
  ended,
  readUpdate,
  report,
  requests,
  serveData,
  withTags,
  type Edition,
  type MapCity,
} from './fixtures/map-update.ts';
import { changed, cityLog } from './fixtures/new-city.ts';
import {
  age,
  filesOf,
  newestOf,
  outdatedIds,
  releasesOf,
  renew,
  savedOf,
  unage,
  untilSaved,
} from './fixtures/panel-renewal.ts';
import { CITY_A, listAll, rootVisitor, signedInResident, unitsOf } from './fixtures/people.ts';
import { card, member, type Member } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import type { Visitor } from './fixtures/visitor.ts';
import { closeAll, fullData, newMapCity, publishMap } from './fixtures/waiting-city.ts';

/**
 * stage3-new-city-versions. O is open, W waits for its opening, D was open and is disabled, N has
 * no map, K is a city of the import command, and M is one that the command does not know yet. One
 * after another: one map update runs at a time, and the command renews every outdated city.
 */
test.describe.configure({ mode: 'serial', timeout: 300_000 });
const SOON = { timeout: 30_000, intervals: [300] };
const HOUSE = 'Центральна 3';

interface PanelCity {
  readonly id: string;
  readonly relation: number;
  readonly edition: Edition;
  readonly name: string;
}
const made: string[] = [];
let admin: Visitor;
let root: Visitor;
let adminId: string;
let O: PanelCity;
let W: PanelCity;
let D: PanelCity;
let N: PanelCity;
let K: MapCity;
let M: MapCity;
let executor: Member;
let complaint: string;
/** Somebody else's data, which nothing here may touch. */
const stranger = savedOf(randomUUID());
const STRANGE = { 'districts.json': 'strange', 'release.json': '{}' };

async function panelCity(): Promise<PanelCity> {
  const edition = fullData();
  const city = await newMapCity(admin, made, edition);
  const { cityName } = await readUpdate(admin, city.id);
  return { ...city, edition, name: cityName.en };
}
/** The layers as the stand-in gives them, by the names of the saved files. */
function layersOf({ districts, streets, areas, buildings }: Edition) {
  const files = Object.entries(buildings).map(([id, them]) => [`buildings-${id}.json`, them]);
  return Object.fromEntries([
    ...files,
    ...[
      ['areas.json', areas],
      ['districts.json', districts],
      ['streets.json', streets],
    ],
  ]) as Record<string, { id: number }[]>;
}
const idsIn = (text: string) =>
  (JSON.parse(text) as { elements: { id: number }[] }).elements.map(({ id }) => id).toSorted();
function expectLayers(files: Record<string, string>, edition: Edition): void {
  const { 'release.json': mark, ...layers } = files;
  expect(mark).toBeDefined();
  const wanted = layersOf(edition);
  expect(Object.keys(layers).toSorted()).toEqual(Object.keys(wanted).toSorted());
  for (const [name, text] of Object.entries(layers)) {
    expect(idsIn(text), name).toEqual(wanted[name]!.map(({ id }) => id).toSorted());
  }
}

const START = ({ name }: PanelCity) => `${name}: updating the published map from its saved data`;
const NO_DATA = ({ name }: PanelCity) =>
  `WARNING: ${name} was not updated. The data of its map is not saved here, or is not enough for ` +
  'this version. Search in this city does not work until a platform admin updates its map in the ' +
  'admin panel ("Map update").';
const linesOf = (output: string) => output.split('\n').map((line) => line.trim());
const warningsIn = (output: string) => linesOf(output).filter((line) => line.startsWith('WARNING'));
const SUMMARY = (renewed: number, failed: number) =>
  `Cities added in the panel: ${renewed} updated, ${failed} not updated`;
/** Exactly these are outdated, or the command would change a city of somebody else. */
async function ageAll(...cities: readonly PanelCity[]): Promise<void> {
  for (const { id } of cities) await age(id);
  expect(await outdatedIds()).toEqual(cities.map(({ id }) => id).toSorted());
}
const searchStatus = async ({ id }: { id: string }) =>
  (await requestSearch(root.api, HOUSE, { cityId: id })).status();
/** Everything of the map but its releases, and when each object was last seen in the data. */
async function mapOf(id: string) {
  const { city, districts, objects, sources } = await liveRows(id);
  return { city, districts, objects, sources: sources.map((it) => it.replace(/,[^,]*$/, '')) };
}
const logsOf = async (id: string) => [
  await cityLog(id),
  await query(
    stackEnv().CATALOG_DATABASE_URL,
    'SELECT a::text AS row FROM catalog_audit_log a WHERE city_id = $1 ORDER BY id',
    [id],
  ),
];

test.beforeAll(async () => {
  test.setTimeout(600_000);
  [admin, root] = await Promise.all([rootVisitor('adminPanel'), rootVisitor()]);
  await mkdir(stranger, { recursive: true });
  for (const [name, text] of Object.entries(STRANGE)) await writeFile(`${stranger}/${name}`, text);
  expect(await outdatedIds()).toEqual([]);
  [K, M] = [await mapCity(), await mapCity()];
  await K.serve(K.first);
  await K.command(true);
  [O, W, D, N] = [await panelCity(), await panelCity(), await panelCity(), await panelCity()];
  for (const { id } of [O, W, D]) await publishMap(admin, id);
  for (const { id } of [O, D]) await changed(admin, id, { enabled: true });
  const { pagesOf } = cityPages(admin);
  // The pages answer 404 until the catalog has read a city.
  for (const { id } of [O, W, D]) {
    const count = () =>
      pagesOf(id).then(
        ({ units }) => units.length,
        () => 0,
      );
    await expect.poll(count, SOON).toBeGreaterThan(0);
  }
  // The public request names open cities only, so the role is changed afterwards.
  executor = await member(root, 'EXECUTOR', { units: (await unitsOf(CITY_A)).slice(0, 1) });
  const [unit] = (await pagesOf(W.id)).units;
  const role = { role: 'EXECUTOR', cityId: W.id, unitIds: [unit!.id] };
  await root.call('PUT', `/staff/accounts/${executor.id}/role`, role, 200);
  const { visitor: author } = await signedInResident();
  await expect
    .poll(async () => (await author.get(`/cities/${O.id}/categories`)).status(), SOON)
    .toBe(200);
  complaint = (
    await submitted(author, {
      objectId: await houseOf(O.id, '3'),
      categoryId: await categoryIn(author, O.id),
      mediaIds: [await photoInCity(author, O.id, await photo('png', 80, 60))],
    })
  ).id;
  await changed(admin, D.id, { enabled: false });
  adminId = (await cityLog(O.id)).at(0)!.actor_id;
});
test.afterAll(async () => {
  // First, because the command renews disabled cities too.
  for (const { id } of [O, W, D]) await unage(id);
  await closeAll(admin, made);
  await Promise.all([K.close(), M.close()]);
  expect(await filesOf(stranger)).toEqual(STRANGE);
  await rm(stranger, { recursive: true });
});

test('stage3-new-city-versions AC-01 ADM-01 D-02: each publication in the panel keeps its data', async () => {
  for (const { id, edition } of [O, W, D]) expectLayers(await untilSaved(id), edition);

  // Another building instead of one: no file and no element of the older data stays.
  const [west] = O.edition.districts;
  const houses = O.edition.buildings[west!.id]!;
  const first = houses.find((it) => it.tags?.['addr:housenumber'] === '1')!;
  const edition = {
    ...O.edition,
    buildings: {
      ...O.edition.buildings,
      [west!.id]: withTags(houses, first.id, { 'addr:housenumber': '1А' }).filter(
        (it) => it.tags?.['addr:housenumber'] !== '8',
      ),
    },
  };
  await writeFile(`${savedOf(O.id)}/buildings-1.json`, '{"elements":[]}');
  await serveData(O.relation, edition);
  O = { ...O, edition };
  await publishMap(admin, O.id);
  expectLayers(await untilSaved(O.id), edition);

  const names = await inGeo<{ id: string; osm_download_name: string | null }>(
    'SELECT id, osm_download_name FROM city WHERE id = ANY($1)',
    [[O.id, W.id, D.id, K.id]],
  );
  for (const { id, osm_download_name: name } of names)
    expect(name).toBe(id === K.id ? K.name : null);
  expect(JSON.parse((await filesOf(K.saved))['release.json']!)).toEqual({
    ...{ cityId: K.id, releaseId: (await newestOf(K.id)).id },
  });
  const log = await readFile(new URL('geo-import.log', LOGS), 'utf8');
  for (const { id } of [O, W, D]) {
    const own = log.split('\n').filter((line) => line.includes(id));
    expect(own.filter((line) => line.includes('No map data was saved'))).toEqual([]);
  }
});

test('stage3-new-city-versions AC-07 AC-08 (found before the download) ADM-01 D-07 O-2: the command makes no second city with a boundary', async () => {
  const text =
    `City ${M.name} was not imported: another city has the same boundary, ${O.name} (${O.id}). ` +
    'Manage that city in the admin panel; if residents must see it first, set ' +
    'VITE_DEFAULT_CITY_ID to its ID.';
  const asked = (await requests()).length;
  for (const flags of [['--publish'], []]) {
    const { code, output } = await M.run(flags, O.relation);
    expect(code).toBe(1);
    expect(output).toContain(text);
    expect(warningsIn(output)).toEqual([]);
  }
  const automatic = await M.run(['--if-missing', '--publish'], O.relation);
  expect([automatic.code, warningsIn(automatic.output)]).toEqual([0, [`WARNING: ${text}`]]);
  expect((await requests()).length).toBe(asked);
  for (const table of ['district', 'geo_object', 'map_release']) {
    expect(await inGeo(`SELECT 1 FROM ${table} WHERE city_id = $1`, [M.id])).toEqual([]);
  }
  expect(await inGeo('SELECT 1 FROM city WHERE id = $1', [M.id])).toEqual([]);

  // A city that has a map already is imported as before.
  const before = (await releasesOf(K.id)).length;
  await serveData(O.relation, K.first);
  await K.command(true, O.relation);
  await serveData(O.relation, O.edition);
  expect(await releasesOf(K.id)).toHaveLength(before + 1);
});

test('stage3-new-city-versions AC-03 ADM-01 D-03: no other city is renewed, and no other flag is taken', async () => {
  const counts = async () =>
    Promise.all([O, W, D, N, K].map(async ({ id }) => (await releasesOf(id)).length));
  const before = await counts();
  expect(before[3]).toBe(0);
  await age(K.id);
  const { code, output } = await renew();
  expect(code, output).toBe(0);
  expect(output).toContain('No map of a city added in the panel needs an update.');
  expect(warningsIn(output)).toEqual([]);
  expect(await counts()).toEqual(before);
  await unage(K.id);

  await ageAll(O);
  for (const more of [K.name, '--publish', '--refresh', '--if-missing']) {
    const refused = await renew(more);
    expect(refused.code, more).toBe(1);
    expect(refused.output).toContain('Usage: pnpm map:import <city>');
  }
  expect(await counts()).toEqual(before);
});

test('stage3-new-city-versions AC-02 AC-09 (the field only) ADM-01 ADM-10 D-01 D-08: a new version brings the search back and changes nothing else', async () => {
  const cities = [O, W, D];
  const { pagesOf } = cityPages(admin);
  const seen = async () => ({
    maps: await Promise.all(cities.map(({ id }) => mapOf(id))),
    pages: await Promise.all([O, W].map(({ id }) => pagesOf(id))),
    logs: await Promise.all(cities.map(({ id }) => logsOf(id))),
    executor: (await listAll<StaffAccount>(root, '/staff/accounts')).find(
      ({ id }) => id === executor.id,
    ),
    complaint: await complaintRows('SELECT c::text AS row FROM complaint c WHERE id = $1', [
      complaint,
    ]),
    asked: (await requests()).length,
  });
  const outdated = () =>
    Promise.all(cities.map(async ({ id }) => (await readUpdate(admin, id)).mapOutdated));
  await unage(O.id);
  const found = await search(root.api, HOUSE, { cityId: O.id });
  expect(found.items.length).toBeGreaterThan(0);
  const before = await seen();
  expect(before.executor?.units).toHaveLength(1);
  expect(before.maps.map(({ city }) => city?.status)).toEqual(['ACTIVE', 'DISABLED', 'DISABLED']);
  expect(await outdated()).toEqual([undefined, undefined, undefined]);

  // The second time the data is that of a release which this command made.
  for (let round = 0; round < 2; round++) {
    const old = await Promise.all(cities.map(({ id }) => newestOf(id)));
    await ageAll(...cities);
    expect(await outdated()).toEqual([true, true, true]);
    expect(await searchStatus(O)).toBe(503);

    const { code, output } = await renew();
    expect(code, output).toBe(0);
    expect(warningsIn(output)).toEqual([]);
    for (const city of cities) expect(linesOf(output)).toContain(START(city));
    expect(linesOf(output)).toContain(SUMMARY(3, 0));
    expect(output.match(/updating the published map/g)).toHaveLength(3);

    for (const [index, { id, edition }] of cities.entries()) {
      const release = await newestOf(id);
      const { id: oldId, update_id, data_date } = old[index]!;
      expect(release.id).not.toBe(oldId);
      expect(release).toMatchObject({ update_id, data_date });
      expect(release.data_version).toBeGreaterThan(1);
      const files = await filesOf(savedOf(id));
      expect(JSON.parse(files['release.json']!)).toEqual({ cityId: id, releaseId: release.id });
      expectLayers(files, edition);
    }
    expect(await search(root.api, HOUSE, { cityId: O.id })).toEqual(found);
    expect(await outdated()).toEqual([undefined, undefined, undefined]);
    expect(await seen()).toEqual(before);
  }
  expect((await readUpdate(admin, N.id)).mapPublishedAt).toBeUndefined();
  await card({ visitor: root }, complaint);
});

test('stage3-new-city-versions AC-06 (202 instead of 200) ADM-01 ADM-10 D-05: a report without changes is published only for an outdated map', async () => {
  const published = async () =>
    (await cityLog(O.id)).filter(({ action }) => action === 'MAP_PUBLISHED');
  const before = await published();
  const [current, same] = await report(admin, O.id);
  expect(same.upToDate).toBe(true);
  await publish(admin, O.id, current, { reviewed: true }, 409);

  await ageAll(O);
  await rm(savedOf(O.id), { recursive: true });
  const asked = (await requests()).length;
  const [id, found] = await report(admin, O.id);
  // So the counter of requests, which stood still above, does count.
  expect((await requests()).length).toBeGreaterThan(asked);
  expect(found.upToDate).toBe(false);
  for (const figures of found.objects) {
    expect(figures).toMatchObject({ added: 0, changed: 0, hidden: 0, returned: 0 });
  }
  expect(found.districts.flatMap(({ marks }) => marks)).toEqual([]);
  expect(await searchStatus(O)).toBe(503);
  await publish(admin, O.id, id, {}, 202);
  expect(await ended(admin, O.id)).toMatchObject({ id, state: 'PUBLISHED' });
  expect(await searchStatus(O)).toBe(200);
  expectLayers(await untilSaved(O.id), O.edition);
  const entries = await published();
  expect(entries).toHaveLength(before.length + 1);
  expect(entries.at(-1)?.actor_id).toBe(adminId);
});

const copyOf = ({ id }: PanelCity) => `${savedOf(id)}.copy`;
async function restore(city: PanelCity): Promise<void> {
  const folder = savedOf(city.id);
  await rm(folder, { recursive: true, force: true });
  await cp(copyOf(city), folder, { recursive: true });
}

test('stage3-new-city-versions AC-04 (three of the cases) AC-05 (real data) ADM-01 D-03 D-04 O-7: data that cannot be used changes nothing, and the next city is renewed', async () => {
  const cities = [O, W, D];
  for (const city of cities) await cp(savedOf(city.id), copyOf(city), { recursive: true });
  try {
    await ageAll(...cities);
    await rm(`${savedOf(O.id)}/release.json`);
    const other = { cityId: W.id, releaseId: randomUUID() };
    await writeFile(`${savedOf(W.id)}/release.json`, JSON.stringify(other));
    await writeFile(`${savedOf(D.id)}/streets.json`, '{"elem');
    const seen = async () => ({
      maps: await Promise.all(cities.map(({ id }) => liveRows(id))),
      files: await Promise.all(cities.map(({ id }) => filesOf(savedOf(id)))),
      asked: (await requests()).length,
      complaint: (await card({ visitor: root }, complaint)).status,
    });
    const before = await seen();
    const { code, output } = await renew();
    expect(code, output).toBe(0);
    expect(warningsIn(output).toSorted()).toEqual(cities.map(NO_DATA).toSorted());
    expect(linesOf(output)).toContain(SUMMARY(0, 3));
    expect(await seen()).toEqual(before);
    expect(await searchStatus(O)).toBe(503);

    // AC-05: one fails and the next is renewed. What is counted here is real data.
    await Promise.all(cities.map(restore));
    await writeFile(`${savedOf(O.id)}/districts.json`, '{"elements":[]}');
    const east = D.edition.districts[1]!;
    await writeFile(`${savedOf(D.id)}/buildings-${east.id}.json`, '{"elements":[]}');
    const [mapO, mapD] = [await liveRows(O.id), await liveRows(D.id)];
    const next = await renew();
    expect(next.code, next.output).toBe(0);
    const warnings = warningsIn(next.output);
    expect(warnings).toHaveLength(2);
    const repeat =
      'Repeat with pnpm map:import --panel-cities, or update its map in the admin panel.';
    for (const [city, reason] of [
      [O, 'The data has no districts'],
      [D, `These districts would be gone or empty: ${east.tags?.['name:en']}`],
    ] as const) {
      expect(warnings).toContain(
        `WARNING: ${city.name} was not updated (${reason}). Search in this city does not work. ${repeat}`,
      );
    }
    expect(linesOf(next.output)).toContain(SUMMARY(1, 2));
    expect([await liveRows(O.id), await liveRows(D.id)]).toEqual([mapO, mapD]);
    expect(await outdatedIds()).toEqual([O.id, D.id].toSorted());

    // Repeated with the data in its place.
    await Promise.all([O, D].map(restore));
    expect(warningsIn((await renew()).output)).toEqual([]);
    expect(await outdatedIds()).toEqual([]);
    expect(await searchStatus(O)).toBe(200);
  } finally {
    for (const city of cities) await rm(copyOf(city), { recursive: true, force: true });
  }
});
