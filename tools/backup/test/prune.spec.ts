import {
  cp,
  mkdir,
  open,
  readdir,
  readFile,
  rename,
  symlink,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { setName } from '../src/domain/set-name.ts';
import { World, type Case } from './support/world.ts';

const NOW = new Date('2026-12-27T12:00:00Z');
const ago = (days: number) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);
const nameOf = (days: number) => setName(ago(days));

let world: World;
/** Sets of 45 (passed), 40 (passed), 35 and 1 days, each with a photo that later sets do not have. */
let aged: Case;
beforeAll(async () => {
  world = await World.create();
  aged = await world.case();
  for (const days of [45, 40, 35, 1]) {
    const photo = await aged.data.addPhoto();
    expect((await aged.run('create', { now: ago(days) })).code).toBe(0);
    if (days >= 40) expect((await aged.run('check', { now: ago(days) })).code).toBe(0);
    await aged.data.sql(
      'media',
      'UPDATE media SET deleted_at = now(), file_key = NULL, preview_key = NULL WHERE id = $1',
      [photo],
    );
  }
  await writeFile(join(aged.folder, 'notes.txt'), 'mine');
});
afterAll(() => world?.close());

const prune = (it: Case) => it.run('prune', { now: NOW });
/** The files that these sets need. */
const needed = async (it: Case, days: readonly number[]) => {
  const manifests = await Promise.all(days.map((day) => it.manifest(nameOf(day))));
  return [
    ...new Set(manifests.flatMap(({ files }) => files.map((file) => file.storedName))),
  ].sort();
};
async function damage(path: string): Promise<void> {
  const file = await open(path, 'r+');
  const at = (await file.stat()).size - 1;
  const { buffer } = await file.read(Buffer.alloc(1), 0, 1, at);
  await file.write(Buffer.from([(buffer[0] ?? 0) ^ 1]), 0, 1, at);
  await file.close();
}

test('AC-09 D-4: only the 45-day set goes, and after a newer pass the others', async () => {
  const it = await aged.copy();
  expect(await it.sets()).toEqual([45, 40, 35, 1].map(nameOf));
  const all = await it.storedFiles();
  const first = await prune(it);
  expect(first.output).toContain('2 backups are older than 30 days and stay');
  expect(first.output).toContain('pnpm backup:check');
  expect(first.code).toBe(0);
  expect(await it.sets()).toEqual([40, 35, 1].map(nameOf));
  // The two objects of the photo that only the oldest set had.
  expect(await it.storedFiles()).toHaveLength(all.length - 2);
  expect(await it.storedFiles()).toEqual(await needed(it, [40, 35, 1]));

  expect((await it.run('check', { now: NOW })).code).toBe(0);
  const second = await prune(it);
  expect(second.output).not.toContain('WARNING');
  expect(second.code).toBe(0);
  expect(await it.sets()).toEqual([nameOf(1)]);
  expect(await it.storedFiles()).toEqual(await needed(it, [1]));
  expect(await readFile(join(it.folder, 'notes.txt'), 'utf8')).toBe('mine');
  expect((await it.run('check', { now: NOW })).code).toBe(0);
});

test('AC-09 4.6: a newer passed set whose file is damaged protects nothing older', async () => {
  const it = await aged.copy();
  const only = await needed(it, [40]);
  const others = await needed(it, [45, 35, 1]);
  await damage(join(it.folder, 'files', only.find((name) => !others.includes(name)) ?? ''));
  const { code, output } = await prune(it);
  // The 45-day set is now the newest one that can be restored for certain.
  expect(output).toContain('3 backups are older than 30 days and stay');
  expect(code).toBe(0);
  expect(await it.sets()).toEqual([45, 40, 35, 1].map(nameOf));
});

test('AC-09 4.6: an unreadable kept manifest keeps every stored file, and exits 1', async () => {
  const it = await aged.copy();
  await damage(join(it.folder, 'sets', nameOf(35), 'manifest.enc'));
  const files = await it.storedFiles();
  const { code, output } = await prune(it);
  expect(output).toContain(`Refused: the manifest is damaged or was altered. Set ${nameOf(35)}`);
  expect(output).toContain('no stored file was removed');
  expect(code).toBe(1);
  expect(await it.storedFiles()).toEqual(files);
  // A set that has expired still goes.
  expect(await it.sets()).toEqual([40, 35, 1].map(nameOf));
});

test('AC-09 4.6: a link in sets or files is not followed, and strange things stay', async () => {
  const it = await aged.copy();
  const outside = join(it.root, 'outside');
  await cp(join(it.folder, 'sets', nameOf(45)), outside, { recursive: true });
  const kept = (await readdir(outside)).sort();
  await writeFile(join(it.root, 'letter'), 'mine');
  const old = nameOf(60);
  await symlink(outside, join(it.folder, 'sets', old));
  const link = `${'a'.repeat(32)}.enc`;
  await symlink(join(it.root, 'letter'), join(it.folder, 'files', link));
  await mkdir(join(it.folder, 'sets', 'holiday'));
  await writeFile(join(it.folder, 'files', 'song.mp3'), 'x');
  // A file of somebody else inside a set that goes.
  await writeFile(join(it.folder, 'sets', nameOf(45), 'mine.txt'), 'x');

  const files = await it.storedFiles();
  const { code, output } = await prune(it);
  // Both can be a moved backup, so every stored file stays.
  expect(output).toContain(`"${old}" in the folder of the backups is not known`);
  expect(output).toContain('"holiday" in the folder of the backups is not known');
  expect(code).toBe(1);
  expect(await it.storedFiles()).toEqual(files);
  expect((await readdir(outside)).sort()).toEqual(kept);
  expect(await readFile(join(it.root, 'letter'), 'utf8')).toBe('mine');
  expect(await it.storedFiles()).toEqual(expect.arrayContaining([link, 'song.mp3']));
  const sets = await it.sets();
  expect(sets).toEqual(expect.arrayContaining([old, 'holiday', `${nameOf(45)}.partial`]));
  expect(await readdir(join(it.folder, 'sets', `${nameOf(45)}.partial`))).toEqual(['mine.txt']);
});

test('AC-09 4.6: strange things in files stay while stored files are removed', async () => {
  const it = await aged.copy();
  const letter = join(it.root, 'letter');
  await writeFile(letter, 'mine');
  const link = `${'a'.repeat(32)}.enc`;
  await symlink(letter, join(it.folder, 'files', link));
  await writeFile(join(it.folder, 'files', 'song.mp3'), 'x');
  const { code, output } = await prune(it);
  expect(output).toContain('Stored files removed 2');
  expect(code).toBe(0);
  const expected = [...(await needed(it, [40, 35, 1])), link, 'song.mp3'].sort();
  expect(await it.storedFiles()).toEqual(expected);
  expect(await readFile(letter, 'utf8')).toBe('mine');
});

test('AC-09 4.6: a renamed old set is not taken for a newer one', async () => {
  const it = await aged.copy();
  // Somebody gives the oldest set the name of a new one, to get the others removed.
  await rename(join(it.folder, 'sets', nameOf(45)), join(it.folder, 'sets', nameOf(0)));
  const { output } = await prune(it);
  expect(output).toContain('2 backups are older than 30 days and stay');
  expect(await it.sets()).toEqual([40, 35, 1, 0].map(nameOf));
});

test.each(['renamed', 'moved, with a link in its place'])(
  'AC-09 4.6: a set that was %s keeps its stored files',
  async (way) => {
    const it = await aged.copy();
    const place = join(it.folder, 'sets', nameOf(35));
    const other = way === 'renamed' ? `${place}-before-update` : join(it.root, 'moved');
    await rename(place, other);
    if (way !== 'renamed') await symlink(other, place);
    const files = await it.storedFiles();
    const { code, output } = await prune(it);
    expect(output).toContain('put the backup back under its old name');
    expect(output).toContain('Take it away only if it is no backup');
    expect(output).toContain('no stored file was removed');
    expect(code).toBe(1);
    expect(await it.storedFiles()).toEqual(files);

    // Back in its place it is as good as before.
    if (way !== 'renamed') await unlink(place);
    await rename(other, place);
    expect((await it.run(['check', '--set', nameOf(35)], { now: NOW })).code).toBe(0);
    expect((await prune(it)).code).toBe(0);
  },
);
