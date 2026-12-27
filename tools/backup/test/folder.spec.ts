import { chmod, lstat, mkdir, readdir, symlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { attachSmallDisk } from './support/small-disk.ts';
import { World, type Case } from './support/world.ts';

let world: World;
let disk: Awaited<ReturnType<typeof attachSmallDisk>>;
beforeAll(async () => {
  world = await World.create();
  disk = await attachSmallDisk(world.folder);
});
afterAll(async () => {
  await disk?.remove();
  await world?.close();
});

const PACKAGE = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
/** Names, kinds, modes and times of one folder level. */
async function treeOf(path: string): Promise<string[]> {
  const names = await readdir(path).catch(() => null);
  if (!names) return ['nothing here'];
  const paths = [path, ...names.sort().map((name) => join(path, name))];
  return Promise.all(
    paths.map(async (it) => {
      const { mode, mtimeMs, size } = await lstat(it);
      return `${it} ${mode} ${mtimeMs} ${size}`;
    }),
  );
}

const cases: Record<string, { make: (it: Case) => Promise<string> | string; reason: string }> = {
  '(a) inside the repository': { make: () => PACKAGE, reason: 'inside the repository' },
  '(a) around the repository': {
    make: () => dirname(dirname(dirname(PACKAGE))),
    reason: 'contains the repository',
  },
  '(b) not there': { make: (it) => join(it.root, 'unmounted'), reason: 'does not exist' },
  '(c) read only': {
    make: async (it) => {
      await chmod(it.folder, 0o500);
      return it.folder;
    },
    reason: 'cannot be written to',
  },
  '(d) with files of somebody': {
    make: async (it) => {
      await writeFile(join(it.folder, 'thesis.txt'), 'x');
      return it.folder;
    },
    reason: 'not backups of this tool',
  },
  '(e) writable by the group': {
    make: async (it) => {
      await chmod(it.folder, 0o770);
      return it.folder;
    },
    reason: 'group or others',
  },
  '(e) writable by others': {
    make: async (it) => {
      await chmod(it.folder, 0o702);
      return it.folder;
    },
    reason: 'group or others',
  },
};
const table = Object.entries(cases).flatMap(([name, it]) => [
  [name, 'directly', it] as const,
  [name, 'through a link', it] as const,
]);

test.each(table)(
  'AC-06 NFR-07: refused and unchanged: %s, %s',
  async (_, way, { make, reason }) => {
    const it = await world.case();
    const target = await make(it);
    let folder = target;
    if (way === 'through a link') {
      folder = join(it.root, 'link');
      await symlink(target, folder);
    }
    const before = [await treeOf(target), await treeOf(it.root)];
    const running = await it.start('create', { env: { BACKUP_DIR: folder } });
    const { code, output } = await running.done;
    expect(output).toContain('BACKUP_DIR');
    expect(output).toContain(reason);
    expect(code).toBe(2);
    // The folder of this run itself lies in the root.
    const withoutRuns = (tree: string[]) => tree.filter((line) => !line.includes('/run-')).slice(1);
    expect([await treeOf(target), withoutRuns(await treeOf(it.root))]).toEqual([
      ...[before[0], withoutRuns(before[1] ?? [])],
    ]);
  },
);

test('AC-06 NFR-07: a disk that fills during the run leaves no finished set', async () => {
  const it = await world.case();
  const folder = join(disk.path, 'backups');
  await mkdir(folder, { mode: 0o700 });
  // Without the large photo the same folder is enough.
  expect((await it.run('create', { env: { BACKUP_DIR: folder } })).code).toBe(0);
  const files = await readdir(join(folder, 'files'));
  await it.data.addPhoto('RESIDENT', 40 * 1024 * 1024);

  const now = new Date(Date.now() + 5_000);
  const { code, output } = await it.run('create', { env: { BACKUP_DIR: folder }, now });
  expect(output).toContain('the backup disk is full');
  expect(code).toBe(1);
  expect(await readdir(join(folder, 'sets'))).toHaveLength(1);
  expect(await readdir(join(folder, 'files'))).toEqual(files);
  expect(await readdir(folder)).not.toContain('.lock');
});

test('AC-06 P-1: without BACKUP_DIR create makes the folder in the home folder', async () => {
  const it = await world.case();
  const running = await it.start('create', { env: { BACKUP_DIR: undefined } });
  const { code, output } = await running.done;
  expect(code).toBe(0);
  const folder = join(running.folder, 'home', 'msrp-backups');
  expect(output).toContain('msrp-backups');
  expect((await lstat(folder)).mode & 0o777).toBe(0o700);
  expect(await readdir(join(folder, 'sets'))).toHaveLength(1);
});
