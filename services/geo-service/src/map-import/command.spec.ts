import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { MAP_DATA_VERSION } from '../domain/map.ts';
import { BoundaryTaken } from './boundary.ts';
import { readSaved, runCommand, type CommandOptions } from './command.ts';
import type { OsmElement } from './domain/osm.ts';
import type { MapOrigin } from './import-city.ts';
import type { KnownRelease } from './import-state.ts';
import { readMark, writeMark } from './saved-data.ts';

const city = {
  ...{ id: 'city-a', name: { uk: 'Альфа', en: 'Alpha' }, timezone: 'Europe/Kyiv' },
  ...{ osmRelationId: 1, districtAdminLevel: 7 },
};
const LAYERS = ['districts', 'streets', 'areas', 'buildings-5'];
const layer = (name: string, id: number) =>
  JSON.stringify({
    elements: name === 'districts' ? [{ type: 'relation', id: 5, members: [] }] : [node(id)],
  });
const node = (id: number) => ({ type: 'node', id, lat: 50, lon: 30 });
const DATE = new Date('2027-01-07T06:00:00Z');
const panel = (over: Partial<KnownRelease> = {}): KnownRelease => ({
  ...{ id: 'release-1', dataVersion: MAP_DATA_VERSION - 1, updateId: 'update-1', dataDate: DATE },
  ...over,
});
const EAST = { uk: 'Східний', en: 'Eastern' };
const fromCommand = { updateId: null, dataDate: null };

vi.mock('node:timers/promises', () => ({ setTimeout: () => Promise.resolve() }));
let folder: string;
const asked = vi.fn<(body: string) => void>();
const printed: string[] = [];
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'msrp-command-'));
  asked.mockClear();
  printed.length = 0;
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation((text: string) => void printed.push(text));
  // The source has other data than the folder.
  vi.stubGlobal('fetch', (_url: string, init: { body: URLSearchParams }) => {
    const query = init.body.get('data') ?? '';
    asked(query);
    return Promise.resolve(new Response(layer(query.includes('boundary') ? 'districts' : 'x', 99)));
  });
});
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await rm(folder, { recursive: true, force: true });
});
async function save(names = LAYERS, releaseId: string | null = 'release-1', cityId = city.id) {
  await rm(folder, { recursive: true, force: true });
  await mkdir(folder);
  for (const name of names) await writeFile(join(folder, `${name}.json`), layer(name, 7));
  if (releaseId) await writeMark(folder, { cityId, releaseId });
}

async function run(
  flags: Partial<CommandOptions['flags']>,
  release: KnownRelease | null,
  works = true,
  checkBoundary = () => Promise.resolve(),
  of: CommandOptions['city'] = city,
) {
  const all = { publish: false, refresh: false, ifMissing: false, ...flags };
  const imported: { ids: number[]; origin: MapOrigin | null; mark: unknown }[] = [];
  const result = await runCommand({
    ...{ city: of, name: 'alpha', folder, url: 'http://source.invalid', flags: all, release },
    checkBoundary,
    importCity: async (elements: readonly OsmElement[], origin) => {
      const ids = elements.map(({ id }) => id).filter((id) => id !== 5);
      imported.push({ ids, origin, mark: await readMark(folder) });
      if (!works) throw new Error('no storage');
      return all.publish ? 'release-2' : null;
    },
  }).then(
    () => 'ended',
    (error: unknown) => (error as Error).message,
  );
  return { result, imported };
}
const SAVED = [7, 7, 7];
const FRESH = [99, 99, 99];
const ADVICE =
  'The published map comes from the admin panel and its data is not saved here. Update the map ' +
  'in the admin panel, or run pnpm map:import alpha --publish --refresh.';

test('stage3-map-publish AC-09 ADM-01 D-08 O-4: when the automatic update publishes', async () => {
  const automatic = { publish: true, ifMissing: true };
  await save();
  const same = await run(automatic, panel());
  // From the files only, and the map still counts as one of the panel.
  expect(same).toEqual({
    result: 'ended',
    imported: [
      {
        ...{ ids: SAVED, origin: { updateId: 'update-1', dataDate: DATE } },
        mark: { cityId: 'city-a', releaseId: 'release-1' },
      },
    ],
  });
  expect(await readMark(folder)).toEqual({ cityId: 'city-a', releaseId: 'release-2' });
  expect(printed).toEqual([]);

  const broken: [string, () => Promise<void>][] = [
    ['the folder is gone', () => rm(folder, { recursive: true })],
    ['no mark', () => save(LAYERS, null)],
    ['the mark of another release', () => save(LAYERS, 'release-0')],
    ['the mark of another city', () => save(LAYERS, 'release-1', 'city-b')],
    ...LAYERS.map((name): [string, () => Promise<void>] => [
      `${name} is missing`,
      () => save(LAYERS.filter((it) => it !== name)),
    ]),
    [
      'a layer cannot be read',
      async () => {
        await save();
        await writeFile(join(folder, 'streets.json'), '{"elem');
      },
    ],
  ];
  for (const [name, prepare] of broken) {
    await prepare();
    const files = await readdir(folder).catch(() => []);
    printed.length = 0;
    expect(await run(automatic, panel()), name).toEqual({ result: 'ended', imported: [] });
    expect(printed, name).toEqual([`WARNING: Alpha was not updated. ${ADVICE}`]);
    expect(await readdir(folder).catch(() => []), name).toEqual(files);
  }
  expect(asked).not.toHaveBeenCalled();

  // A current map needs nothing, whatever is saved.
  printed.length = 0;
  const current = panel({ dataVersion: MAP_DATA_VERSION });
  expect(await run(automatic, current)).toEqual({ result: 'ended', imported: [] });
  expect(printed).toEqual([]);

  // A map of the command is updated as before: what is missing is downloaded.
  await save(['districts', 'streets'], null);
  const older = await run(automatic, panel(fromCommand));
  expect(older.imported).toMatchObject([{ ids: [7, 99, 99], origin: null }]);
  expect(asked).toHaveBeenCalledTimes(2);
  await save([], null);
  expect((await run(automatic, null)).imported).toMatchObject([{ ids: FRESH, origin: null }]);
});

test('stage3-map-publish AC-09 ADM-01 O-5: a person cannot bring back an older map by mistake', async () => {
  const current = panel({ dataVersion: MAP_DATA_VERSION });
  await save(LAYERS, null);
  for (const release of [current, panel()]) {
    expect(await run({ publish: true }, release)).toEqual({ result: ADVICE, imported: [] });
  }
  expect(asked).not.toHaveBeenCalled();
  expect(await readdir(folder)).toHaveLength(4);

  await save();
  expect((await run({ publish: true }, current)).imported).toMatchObject([
    { ids: SAVED, origin: { updateId: 'update-1' } },
  ]);
  const fresh = await run({ publish: true, refresh: true }, current);
  // Asked for, so it is the map of the command from now on.
  expect(fresh).toMatchObject({ result: 'ended', imported: [{ ids: FRESH, origin: null }] });
  expect(await readMark(folder)).toEqual({ cityId: 'city-a', releaseId: 'release-2' });
});

test('stage3-map-publish AC-09 ADM-01: which run writes a mark', async () => {
  const current = panel({ dataVersion: MAP_DATA_VERSION });
  const own = { cityId: 'city-a', releaseId: 'release-1' };
  await save();
  // It only looks at what is there.
  expect((await run({}, current)).imported).toMatchObject([{ ids: SAVED, mark: own }]);
  expect(await readMark(folder)).toEqual(own);
  // Data that was only looked at is not the data of the release.
  expect((await run({ refresh: true }, current)).imported).toMatchObject([
    { ids: FRESH, mark: null },
  ]);
  expect(await readMark(folder)).toBeNull();
  expect((await run({ publish: true }, current)).result).toBe(ADVICE);

  // One missing layer makes it mixed data.
  await save(['districts', 'streets', 'areas']);
  await run({}, current);
  expect(await readMark(folder)).toBeNull();

  await save();
  const failed = await run({ publish: true, refresh: true }, current, false);
  expect(failed.result).toBe('no storage');
  expect(await readMark(folder)).toBeNull();
});

test('stage3-new-city-versions AC-07 AC-08 (the command) ADM-01 D-07 O-2: a person gets an error, the start of an installation a warning', async () => {
  const holder = { id: 'city-c', name: { en: 'Gamma' } };
  const text =
    'Alpha was not imported: another city has the same boundary, Gamma (city-c). Manage that city ' +
    'in the admin panel; if residents must see it first, set VITE_DEFAULT_CITY_ID to its ID.';
  const taken = () => Promise.reject(new BoundaryTaken(city, holder));
  await save([], null);
  for (const flags of [{}, { publish: true }, { publish: true, refresh: true }]) {
    expect(await run(flags, null, true, taken)).toEqual({ result: text, imported: [] });
  }
  expect(printed).toEqual([]);
  const automatic = { publish: true, ifMissing: true };
  expect(await run(automatic, null, true, taken)).toEqual({ result: 'ended', imported: [] });
  expect(printed).toEqual([`WARNING: ${text}`]);
  // The refusal came before the download.
  expect(asked).not.toHaveBeenCalled();

  // Found only under the lock, after a first import had downloaded everything.
  const late = async (flags: CommandOptions['flags'], error: Error) =>
    runCommand({
      ...{ city, name: 'alpha', folder, url: 'http://source.invalid', flags, release: null },
      checkBoundary: () => Promise.resolve(),
      importCity: () => Promise.reject(error),
    });
  const all = { ...automatic, refresh: false };
  printed.length = 0;
  await late(all, new BoundaryTaken(city, holder));
  expect(printed).toEqual([`WARNING: ${text}`]);
  await expect(late({ ...all, ifMissing: false }, new BoundaryTaken(city, holder))).rejects.toThrow(
    text,
  );
  // Anything else still stops the start: there would be no map at all.
  await expect(late(all, new Error('no storage'))).rejects.toThrow('no storage');
});

test('stage3-edited-borders AC-06 AC-NFR-01 (the command only) ADM-04 G-3: a release of borders uses the data of the release that it names', async () => {
  const automatic = { publish: true, ifMissing: true };
  await save(LAYERS, 'release-1');
  const ofBorders = panel({ id: 'release-borders', dataReleaseId: 'release-1' });
  const { result, imported } = await run(automatic, ofBorders);
  expect([result, imported[0]?.ids, asked.mock.calls]).toEqual(['ended', SAVED, []]);
  // The data belongs to the new release from now on.
  expect(await readMark(folder)).toEqual({ cityId: 'city-a', releaseId: 'release-2' });

  // The same release that names none has no data here.
  await save(LAYERS, 'release-1');
  expect((await run(automatic, panel({ id: 'release-borders' }))).imported).toEqual([]);
  await save(LAYERS, 'release-borders');
  expect((await run(automatic, ofBorders)).imported).toEqual([]);
});

test('stage3-edited-borders AC-01 AC-NFR-01 (saved data only) ADM-02 O-1: the buildings of a kept border are read when they were saved', async () => {
  const ring = [[30, 50] as const, [31, 50] as const, [30, 51] as const, [30, 50] as const];
  const kept = { ...city, keptBorders: [{ districtId: 'east', name: EAST, rings: [ring] }] };
  const idsOf = async () => (await readSaved(kept, folder, 'release-1'))?.map(({ id }) => id);
  await save();
  // Saved before the border was edited.
  expect(await idsOf()).toEqual([5, ...SAVED]);
  await writeFile(join(folder, 'kept-east.json'), layer('kept', 8));
  expect(await idsOf()).toEqual([5, ...SAVED, 8]);
  // What cannot be read is not the same as what was never saved.
  await writeFile(join(folder, 'kept-east.json'), '{');
  expect(await idsOf()).toBeUndefined();
  await rm(join(folder, 'kept-east.json'));
  await rm(join(folder, 'streets.json'));
  expect(await idsOf()).toBeUndefined();
});

test('stage3-boundary-publish AC-11 (the command only) ADM-02 O-7 G-12: when only the buildings of a kept border are missing and the source is silent, the saved data is published', async () => {
  const ring = [[30, 50] as const, [31, 50] as const, [30, 51] as const, [30, 50] as const];
  const borders = [
    { districtId: 'east', name: EAST, rings: [ring] },
    { districtId: 'west', name: { uk: 'Західний', en: 'Western' }, rings: [ring] },
  ];
  const kept = { ...city, keptBorders: borders };
  const go = (flags: Partial<CommandOptions['flags']>) =>
    run(flags, panel(fromCommand), true, undefined, kept);
  const automatic = { publish: true, ifMissing: true };
  const answering = globalThis.fetch;
  const silent = (_url: string, init: { body: URLSearchParams }) => {
    asked(init.body.get('data') ?? '');
    return Promise.reject(new Error('no route'));
  };
  const names = () => printed.map((text) => /edited district (\w+) \(/.exec(text)?.[1]);

  await save(LAYERS, null);
  vi.stubGlobal('fetch', silent);
  const { result, imported } = await go(automatic);
  expect([result, imported[0]?.ids, names()]).toEqual(['ended', SAVED, ['Eastern', 'Western']]);
  expect(printed[0]).toContain('Східний');
  // Every attempt was about the first border.
  const questions = asked.mock.calls.map(([query]) => query);
  expect(questions).toHaveLength(10);
  expect(new Set(questions).size).toBe(1);
  expect(questions[0]).toContain('poly:');
  expect(await readdir(folder)).not.toContain('kept-east.json');

  // A person who asks for the import gets the error, as before.
  for (const flags of [{ publish: true }, {}]) {
    expect((await go(flags)).result).toMatch(/Overpass request failed/);
  }
  // With another layer missing the data would be incomplete, also when that one is answered.
  await save(['districts', 'streets', 'buildings-5'], null);
  printed.length = 0;
  vi.stubGlobal('fetch', (url: string, init: { body: URLSearchParams }) =>
    (init.body.get('data') ?? '').includes('poly:')
      ? silent(url, init)
      : Promise.resolve(new Response(layer('areas', 99))),
  );
  expect(await go(automatic)).toEqual({ result: 'ended', imported: [] });
  expect(printed).toEqual([expect.stringContaining('Alpha was not updated')]);

  // What the source answers is used and saved.
  await save(LAYERS, null);
  printed.length = 0;
  vi.stubGlobal('fetch', answering);
  expect((await go(automatic)).imported[0]?.ids).toEqual([...SAVED, 99, 99]);
  expect(printed).toEqual([]);
  expect(await readdir(folder)).toContain('kept-east.json');
});
