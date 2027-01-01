import fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  markDownload,
  moveDownloads,
  readMark,
  savedFolder,
  writeMark,
  type MoveOptions,
  type NewestRelease,
} from './saved-data.ts';

const UPDATE = '5a0c9e52-7f1d-4d0c-8a53-1c2d3e4f5a01';
const mark = { cityId: 'city-a', releaseId: 'release-2' };
let root: string;
let downloads: string;
let saved: string;
beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), 'msrp-saved-'));
  [downloads, saved] = [join(root, 'updates'), join(root, 'osm')];
  const folder = join(downloads, UPDATE);
  await fs.mkdir(join(folder, 'tiles'), { recursive: true });
  await fs.writeFile(join(folder, 'tiles', 'city.pmtiles'), 'map');
  for (const name of ['districts', 'streets', 'buildings-1']) {
    await fs.writeFile(join(folder, `${name}.json`), `new ${name}`);
  }
  await fs.mkdir(join(saved, 'alpha'), { recursive: true });
  await fs.writeFile(join(saved, 'alpha', 'districts.json'), 'old districts');
  await fs.writeFile(join(saved, 'alpha', 'buildings-9.json'), 'old buildings');
  await fs.mkdir(join(saved, 'beta'));
});
afterEach(async () => {
  vi.restoreAllMocks();
  await fs.rm(root, { recursive: true, force: true });
});

const move = (over: Partial<MoveOptions> = {}, newest: Partial<NewestRelease> = {}) =>
  moveDownloads({
    ...{ downloads, saved },
    newestOf: () => Promise.resolve({ releaseId: 'release-2', downloadName: 'alpha', ...newest }),
    ...over,
  });
const namesIn = async (folder: string) => (await fs.readdir(folder)).toSorted();
/** Without its mark the rest of a download is nobody's, and is cleaned up with the others. */
async function expectMoved(hasRest = false) {
  expect(await namesIn(saved)).toEqual(['alpha', 'beta']);
  expect(await namesIn(join(saved, 'alpha'))).toEqual([
    ...['buildings-1.json', 'districts.json', 'release.json', 'streets.json'],
  ]);
  expect(await fs.readFile(join(saved, 'alpha', 'districts.json'), 'utf8')).toBe('new districts');
  expect(await readMark(join(saved, 'alpha'))).toEqual(mark);
  expect(await namesIn(downloads)).toEqual(hasRest ? [UPDATE] : []);
  expect(await readMark(join(downloads, UPDATE))).toBeNull();
}

test('stage3-map-publish AC-09 (with real folders) ADM-01 D-08: a swap stopped after any step is finished later', async () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const folder = join(downloads, UPDATE);
  expect(await markDownload(folder, mark)).toBe(true);
  const original = join(root, 'original');
  await fs.cp(downloads, join(original, 'updates'), { recursive: true });
  await fs.cp(saved, join(original, 'osm'), { recursive: true });

  /** Does so many steps, and then nothing works any more. */
  const stoppedAfter = (steps: number) => {
    let left = steps;
    const guarded =
      <A extends unknown[]>(work: (...args: A) => Promise<unknown>) =>
      async (...args: A) => {
        if (left-- <= 0) throw new Error('stopped');
        await work(...args);
      };
    const { cp, rename } = fs;
    /** Removing a folder is not one step: it can stop when some of its files are gone. */
    const rm: typeof fs.rm = async (path, options) => {
      if (left === 0) await fs.rm(`${String(path)}/districts.json`, { force: true });
      await guarded(fs.rm)(path, options);
    };
    return {
      cp: guarded(cp),
      rename: guarded(rename),
      rm,
    } as MoveOptions['files'] & {};
  };
  let steps = 0;
  for (; ; steps++) {
    await fs.rm(downloads, { recursive: true, force: true });
    await fs.rm(saved, { recursive: true, force: true });
    await fs.cp(join(original, 'updates'), downloads, { recursive: true });
    await fs.cp(join(original, 'osm'), saved, { recursive: true });
    const left = await move({ files: stoppedAfter(steps) });
    if (left.length === 0) break;
    // It stays for the next poll, which knows nothing about this one.
    expect(left).toEqual([UPDATE]);
    expect(await move()).toEqual([]);
    await expectMoved(steps === 7);
  }
  // Removing the remains, the copy, both renamings, both removals and the mark before the last.
  expect(steps).toBe(8);
  await expectMoved();
  expect(errors).toHaveBeenCalledTimes(8);
  expect(errors.mock.calls.join()).not.toContain('stopped');
});

test('stage3-map-publish AC-09 AC-05 (with real folders) ADM-01: a download that is not the published map stays away', async () => {
  const before = await namesIn(join(saved, 'alpha'));
  const folder = join(downloads, UPDATE);
  // Without a mark it was only prepared, or failed before its end.
  expect(await move()).toEqual([]);
  await writeMark(folder, mark);
  for (const newest of [
    { releaseId: 'release-1' },
    { releaseId: null },
    { releaseId: 'release-3' },
    { downloadName: null },
    { downloadName: '../beta' },
  ]) {
    expect(await move({}, newest)).toEqual([]);
  }
  expect(await move({ newestOf: () => Promise.resolve(null) })).toEqual([]);
  expect(await namesIn(join(saved, 'alpha'))).toEqual(before);
  expect(await namesIn(downloads)).toEqual([UPDATE]);

  await fs.rm(join(saved, 'alpha'), { recursive: true });
  expect(await move()).toEqual([]);
  await expectMoved();
});

test('stage3-map-publish AC-09 (the mark only) ADM-01: a download that is gone gets no mark', async () => {
  expect(await markDownload(join(root, 'nothing'), mark)).toBe(false);
  await fs.rm(join(downloads, UPDATE, 'districts.json'));
  expect(await markDownload(join(downloads, UPDATE), mark)).toBe(false);
  expect(await readMark(join(downloads, UPDATE))).toBeNull();
  for (const wrong of ['', 'null', '[]', '{"cityId":"city-a"}']) {
    await fs.writeFile(join(saved, 'alpha', 'release.json'), wrong);
    expect(await readMark(join(saved, 'alpha'))).toBeNull();
  }
});

test('stage3-new-city-versions AC-01 (with real folders) ADM-01 D-02: a city without a name is saved by its ID', async () => {
  const cityId = '11111111-2222-4333-8444-aaaabbbbcccc';
  const own = { cityId, releaseId: 'release-2' };
  const folder = join(downloads, UPDATE);
  const target = join(saved, `city-${cityId}`);
  expect(savedFolder(cityId, null)).toBe(`city-${cityId}`);
  expect(savedFolder(cityId, 'alpha')).toBe('alpha');
  await fs.mkdir(target);
  await fs.writeFile(join(target, 'buildings-9.json'), 'old buildings');
  const original = join(root, 'original');
  await writeMark(folder, own);
  await fs.cp(downloads, original, { recursive: true });

  const unnamed = { downloadName: null };
  const layers = ['buildings-1.json', 'districts.json', 'release.json', 'streets.json'];
  for (let round = 0; round < 2; round++) {
    // The second time over the data of its own earlier publication.
    await fs.cp(original, downloads, { recursive: true });
    expect(await move({}, unnamed)).toEqual([]);
    expect(await namesIn(target)).toEqual(layers);
    expect(await readMark(target)).toEqual(own);
    expect(await namesIn(downloads)).toEqual([]);
    expect(await namesIn(saved)).toEqual(['alpha', 'beta', `city-${cityId}`]);
  }
  expect(await fs.readFile(join(saved, 'alpha', 'districts.json'), 'utf8')).toBe('old districts');

  // With a name it is the folder that the command reads.
  await fs.cp(original, downloads, { recursive: true });
  await move();
  expect(await readMark(join(saved, 'alpha'))).toEqual(own);

  // The ID of a mark is read from a file, so it must never lead out of the folder.
  for (const wrong of ['../beta', 'x/../../beta', '', UPDATE.toUpperCase()]) {
    await fs.cp(original, downloads, { recursive: true });
    await writeMark(folder, { cityId: wrong, releaseId: 'release-2' });
    await move({}, unnamed);
    expect(await namesIn(saved)).toEqual(['alpha', 'beta', `city-${cityId}`]);
    expect(await namesIn(downloads)).toEqual([UPDATE]);
  }
});
