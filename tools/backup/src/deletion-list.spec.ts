import { createHash, randomBytes } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { BackupFolder } from './adapters/backup-folder.ts';
import { findListSources, mergeLists, sourceLine } from './deletion-list.ts';
import { BackupKey } from './domain/crypto.ts';
import { RefusedSet } from './domain/failure.ts';
import type { Manifest } from './domain/manifest.ts';

const key = new BackupKey(randomBytes(32));
let root: string;
beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'bk-list-'));
});
afterAll(() => rm(root, { recursive: true, force: true }));

type State = 'good' | 'no manifest' | 'damaged dump' | 'no dump' | 'no accounts';
/** A folder with these sets, oldest first. The dumps are files, because their bytes are compared. */
async function folderWith(sets: Record<string, State>): Promise<BackupFolder> {
  const content = randomBytes(100);
  for (const [set, state] of Object.entries(sets)) {
    await rm(join(root, set), { force: true });
    if (state !== 'no dump') {
      await writeFile(join(root, set), state === 'damaged dump' ? randomBytes(100) : content);
    }
  }
  const sha256 = createHash('sha256').update(content).digest('hex');
  const identity = { dump: 'identity', storedSize: 100, storedSha256: sha256 };
  const rowsOf = (set: string) => (sets[set] === 'no accounts' ? {} : { 'public.citizen': 0 });
  return {
    sets: () => Promise.resolve(Object.keys(sets).map((name) => ({ name, takenAt: new Date(0) }))),
    readManifest: (set: string) =>
      sets[set] === 'no manifest'
        ? Promise.reject(new RefusedSet(set, 'the manifest is damaged'))
        : Promise.resolve({
            set,
            databases: { identity: { ...identity, rows: rowsOf(set) } },
          } as unknown as Manifest),
    inSet: (set: string) => join(root, set),
  } as unknown as BackupFolder;
}

/** The sets whose lists are read, newest first, and the others. */
async function found(folder: BackupFolder) {
  const { readable, unreadable } = await findListSources(folder, key);
  return [readable.map(({ set }) => set), unreadable];
}

test('AC-04 PRV-07 D-11: the lists come from every set, newest first', async () => {
  const folder = await folderWith({ a: 'good', b: 'good', c: 'good' });
  expect(await found(folder)).toEqual([['c', 'b', 'a'], []]);
});

test.each(['no manifest', 'damaged dump', 'no dump', 'no accounts'] as const)(
  'AC-04 PRV-07 P-8: a set with %s is named, wherever it is, and the others are used',
  async (state) => {
    expect(await found(await folderWith({ a: 'good', b: 'good', c: state }))).toEqual([
      ['b', 'a'],
      ['c'],
    ]);
    expect(await found(await folderWith({ a: state, b: 'good', c: 'good' }))).toEqual([
      ['c', 'b'],
      ['a'],
    ]);
  },
);

test('AC-04 PRV-07 D-11: an account that any list names is deleted, once, since the first time', () => {
  const [early, late] = [new Date('2026-12-01T00:00:00Z'), new Date('2026-12-02T00:00:00Z')];
  const lists = [
    [],
    [{ id: 'b', deletedAt: late }],
    [
      { id: 'a', deletedAt: late },
      { id: 'b', deletedAt: early },
    ],
    [{ id: 'b', deletedAt: late }],
  ];
  expect(mergeLists(lists)).toEqual([
    { id: 'a', deletedAt: late },
    { id: 'b', deletedAt: early },
  ]);
  expect(mergeLists([[], []])).toEqual([]);
});

test.each([
  [['a'], 'a'],
  [['b', 'a'], 'b and 1 older backup'],
  [['c', 'b', 'a'], 'c and 2 older backups'],
])('AC-04: the operator reads where the lists of %j come from', (sets, expected) => {
  const readable = sets.map((set) => ({ set })) as unknown as [Manifest, ...Manifest[]];
  const line = sourceLine({ readable, unreadable: [] });
  expect(line).toBe(`Deleted accounts are taken from ${expected}`);
});

test('AC-04 PRV-07: without any readable list the restore fails instead of taking nobody as deleted', async () => {
  const folder = await folderWith({ a: 'damaged dump', b: 'no manifest' });
  await expect(findListSources(folder, key)).rejects.toThrow(
    'Failed: no backup with a readable list of deleted accounts was found',
  );
});

test('AC-04: an error that nobody expected is not taken for a damaged set', async () => {
  const folder = await folderWith({ a: 'good' });
  const broken = { ...folder, readManifest: () => Promise.reject(new Error('EIO')) };
  await expect(findListSources(broken as unknown as BackupFolder, key)).rejects.toThrow('EIO');
});
