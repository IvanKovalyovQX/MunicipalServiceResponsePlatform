import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type pg from 'pg';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { MAP_DATA_VERSION } from '../domain/map.ts';
import { readArguments } from './arguments.ts';
import type { OsmElement } from './domain/osm.ts';
import {
  outdatedPanelCities,
  outdatedPanelCity,
  renewPanelCities,
  type PanelCity,
  type RenewalOptions,
} from './renewal.ts';
import { readMark, savedFolder, writeMark } from './saved-data.ts';

/** What a later version would read besides. */
const later = vi.hoisted(() => ({ needsParks: false }));
vi.mock('./overpass.ts', async (original) => {
  const real = await original<typeof import('./overpass.ts')>();
  const cityLayers: typeof real.cityLayers = async (city, layer) => [
    ...(await real.cityLayers(city, layer)),
    ...(later.needsParks ? await layer('parks', 'parks') : []),
  ];
  return { ...real, cityLayers };
});

const DATE = new Date('2027-01-07T06:00:00Z');
const LAYERS = ['districts', 'streets', 'areas', 'buildings-5'];
const ALPHA = '11111111-1111-4111-8111-111111111111';
const BETA = '22222222-2222-4222-8222-222222222222';
const cityOf = (id: string, en: string): PanelCity => ({
  ...{ id, name: { uk: `Місто ${en}`, en }, timezone: 'Europe/Kyiv', osmRelationId: 1 },
  ...{ districtAdminLevel: 7, releaseId: `old release of ${en}` },
  origin: { updateId: `update of ${en}`, dataDate: DATE },
});
const [alpha, beta] = [cityOf(ALPHA, 'Alpha'), cityOf(BETA, 'Beta')];
const layer = (name: string) =>
  JSON.stringify({
    elements:
      name === 'districts'
        ? [{ type: 'relation', id: 5, members: [] }]
        : [{ type: 'node', id: 7, lat: 50, lon: 30 }],
  });

let saved: string;
const asked = vi.fn(() => Promise.reject(new Error('The source was asked')));
/** What is printed and done, in order. */
const order: string[] = [];
beforeEach(async () => {
  saved = await mkdtemp(join(tmpdir(), 'msrp-renewal-'));
  asked.mockClear();
  order.length = 0;
  later.needsParks = false;
  vi.spyOn(console, 'log').mockImplementation((text: string) => void order.push(text));
  vi.spyOn(console, 'warn').mockImplementation((text: string) => void order.push(text));
  vi.stubGlobal('fetch', asked);
});
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await rm(saved, { recursive: true, force: true });
});
const folderOf = (id: string) => join(saved, savedFolder(id, null));
async function save({ id, releaseId }: PanelCity, names = LAYERS) {
  const folder = folderOf(id);
  await rm(folder, { recursive: true, force: true });
  await mkdir(folder);
  for (const name of names) await writeFile(join(folder, `${name}.json`), layer(name));
  await writeMark(folder, { cityId: id, releaseId });
}
const contentOf = async (folder: string) => {
  const names = (await readdir(folder).catch(() => [])).toSorted();
  return Promise.all(names.map(async (it) => [it, await readFile(join(folder, it), 'utf8')]));
};

/** The cities of a database, each outdated until it is published. */
function setUp(cities: readonly PanelCity[], over: Partial<RenewalOptions> = {}) {
  const left = new Map(cities.map((city) => [city.id, city]));
  const imported: { city: PanelCity; ids: number[] }[] = [];
  const importCity = (city: PanelCity, elements: readonly OsmElement[]) => {
    order.push(`import ${city.name.en}`);
    imported.push({ city, ids: elements.map(({ id }) => id) });
    left.delete(city.id);
    return Promise.resolve(`new release of ${city.name.en}`);
  };
  const run = () =>
    renewPanelCities({
      list: () => Promise.resolve(cities),
      find: (id) => Promise.resolve(left.get(id) ?? null),
      ...{ folderOf, importCity, ...over },
    });
  return { imported, left, run, importCity };
}
const START = (en: string) => `${en}: updating the published map from its saved data`;
const END = (renewed: number, failed: number) =>
  `Cities added in the panel: ${renewed} updated, ${failed} not updated`;
const NO_DATA = (en: string) =>
  `WARNING: ${en} was not updated. The data of its map is not saved here, or is not enough for ` +
  'this version. Search in this city does not work until a platform admin updates its map in the ' +
  'admin panel ("Map update").';
const FAILED = (en: string, error: string) =>
  `WARNING: ${en} was not updated (${error}). Search in this city does not work. Repeat with ` +
  'pnpm map:import --panel-cities, or update its map in the admin panel.';

test('stage3-new-city-versions AC-02 (what is passed on) ADM-01 D-01 D-08: the saved data and its old origin', async () => {
  await save(alpha);
  const first = setUp([alpha]);
  await first.run();
  // From the files only, and the map still counts as one of the panel.
  expect(first.imported).toEqual([{ city: alpha, ids: [5, 7, 7, 7] }]);
  expect(await readMark(folderOf(ALPHA))).toEqual({
    ...{ cityId: ALPHA, releaseId: 'new release of Alpha' },
  });
  expect(order).toEqual([START('Alpha'), 'import Alpha', END(1, 0)]);

  // So the version after the next one finds it again.
  const next = setUp([{ ...alpha, releaseId: 'new release of Alpha' }]);
  await next.run();
  expect(next.imported).toHaveLength(1);
  expect(asked).not.toHaveBeenCalled();
});

test('stage3-new-city-versions AC-04 (every case) ADM-01 D-04: nothing is asked for and nothing changes', async () => {
  const folder = folderOf(ALPHA);
  const mark = (cityId: string, releaseId: string) => writeMark(folder, { cityId, releaseId });
  const cases: [string, () => Promise<unknown>][] = [
    ['no folder', () => rm(folder, { recursive: true })],
    ['no mark', () => rm(join(folder, 'release.json'))],
    ['the mark of another release', () => mark(ALPHA, 'a release after a restore')],
    ['the mark of another city', () => mark(BETA, alpha.releaseId)],
    ...LAYERS.map((name): [string, () => Promise<unknown>] => [
      `${name} is missing`,
      () => rm(join(folder, `${name}.json`)),
    ]),
    ['a layer cannot be read', () => writeFile(join(folder, 'streets.json'), '{"elem')],
    ['only this version needs a layer', () => Promise.resolve((later.needsParks = true))],
  ];
  for (const [name, prepare] of cases) {
    await save(alpha);
    await prepare();
    const before = await contentOf(folder);
    order.length = 0;
    const { imported, run } = setUp([alpha]);
    await run();
    expect(order, name).toEqual([START('Alpha'), NO_DATA('Alpha'), END(0, 1)]);
    expect(imported, name).toEqual([]);
    expect(await contentOf(folder), name).toEqual(before);
  }
  expect(asked).not.toHaveBeenCalled();
});

test('stage3-new-city-versions AC-05 (one failure) ADM-01 D-03: the next city goes on', async () => {
  for (const reason of [
    ...['The data has no districts', 'These districts would be gone or empty: East'],
    ...['Connection terminated unexpectedly', 'no Docker', 'no storage'],
  ]) {
    await save(alpha);
    await save(beta);
    const before = await contentOf(folderOf(ALPHA));
    order.length = 0;
    const setting = setUp([alpha, beta]);
    const { run } = setUp([alpha, beta], {
      find: (id) => Promise.resolve(setting.left.get(id) ?? null),
      importCity: (city, elements) =>
        city.id === ALPHA ? Promise.reject(new Error(reason)) : setting.importCity(city, elements),
    });
    await run();
    expect(order).toEqual([
      ...[START('Alpha'), FAILED('Alpha', reason)],
      ...[START('Beta'), 'import Beta', END(1, 1)],
    ]);
    expect(await contentOf(folderOf(ALPHA))).toEqual(before);
  }

  // Without the database nothing can be said about any city, and the caller has to know it.
  await expect(
    setUp([], { list: () => Promise.reject(new Error('no database')) }).run(),
  ).rejects.toThrow('no database');
  // Lost after the list: every city is warned about.
  order.length = 0;
  await setUp([alpha, beta], { find: () => Promise.reject(new Error('gone')) }).run();
  expect(order).toEqual([
    ...[START('Alpha'), FAILED('Alpha', 'gone'), START('Beta'), FAILED('Beta', 'gone')],
    END(0, 2),
  ]);
});

test('stage3-new-city-versions AC-05 (renewed by somebody else) ADM-01: a city with a current map gets no warning', async () => {
  // Before its turn.
  const before = setUp([alpha]);
  before.left.clear();
  await before.run();
  expect(before.imported).toEqual([]);
  expect(order).toEqual([START('Alpha'), END(1, 0)]);

  // While this run waited for its turn.
  await save(alpha);
  order.length = 0;
  const meanwhile = setUp([alpha]);
  const { run } = setUp([alpha], {
    find: (id) => Promise.resolve(meanwhile.left.get(id) ?? null),
    importCity: () => {
      meanwhile.left.clear();
      return Promise.reject(new Error('The map was published while this command waited.'));
    },
  });
  await run();
  expect(order).toEqual([START('Alpha'), END(1, 0)]);
});

test('stage3-new-city-versions AC-03 (the choice and the words) ADM-01: nothing to do, and no other flag', async () => {
  await setUp([]).run();
  expect(order).toEqual(['No map of a city added in the panel needs an update.']);

  expect(readArguments(['--panel-cities'])).toEqual({ kind: 'panel-cities' });
  for (const other of ['kyiv', '--publish', '--refresh', '--if-missing', '--panel-cities', '-x']) {
    expect(readArguments(['--panel-cities', other]), other).toBeNull();
    expect(readArguments([other, '--panel-cities']), other).toBeNull();
  }
  for (const wrong of [[], ['../kyiv'], ['--other', 'kyiv'], ['--publish']]) {
    expect(readArguments(wrong)).toBeNull();
  }
  expect(readArguments(['kyiv', '--if-missing', '--publish'])).toEqual({
    ...{ kind: 'city', name: 'kyiv' },
    flags: { publish: true, refresh: false, ifMissing: true },
  });

  const statements: { text: string; values: unknown[] }[] = [];
  const query = (text: string, values: unknown[]) => {
    statements.push({ text: text.replaceAll(/\s+/g, ' '), values });
    const { releaseId, origin, ...city } = alpha;
    const row = { ...city, releaseId, origin: { updateId: origin.updateId }, dataDate: DATE };
    return Promise.resolve({ rows: [row] });
  };
  const db = { query } as unknown as pg.ClientBase;
  expect(await outdatedPanelCities(db)).toEqual([alpha]);
  expect(await outdatedPanelCity(db, ALPHA)).toEqual(alpha);
  for (const { text, values } of statements) {
    for (const condition of [
      ...['c.osm_download_name IS NULL', 'r.update_id IS NOT NULL', 'r.data_version < $1'],
      'ORDER BY published_at DESC LIMIT 1',
    ]) {
      expect(text).toContain(condition);
    }
    expect(text).not.toMatch(/status|awaits_opening/);
    expect(values[0]).toBe(MAP_DATA_VERSION);
  }
  expect(statements[1]?.values).toEqual([MAP_DATA_VERSION, ALPHA]);
});

test('stage3-edited-borders AC-06 (the renewal only) ADM-04 G-3: a release of borders is renewed from the data that it names, and decided on by itself', async () => {
  await save(alpha);
  const ofBorders = { ...alpha, releaseId: 'borders', dataReleaseId: alpha.releaseId };
  const { imported, run } = setUp([ofBorders]);
  await run();
  expect(imported.map(({ city }) => city.releaseId)).toEqual(['borders']);
  expect(await readMark(folderOf(ALPHA))).toEqual({
    ...{ cityId: ALPHA, releaseId: 'new release of Alpha' },
  });
  expect(asked).not.toHaveBeenCalled();

  await save(alpha);
  const unnamed = setUp([{ ...alpha, releaseId: 'borders' }]);
  await unnamed.run();
  expect(unnamed.imported).toEqual([]);
});
