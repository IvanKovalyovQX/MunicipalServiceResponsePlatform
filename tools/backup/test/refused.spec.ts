import { randomBytes } from 'node:crypto';
import { cp, open, rename, rm, stat, truncate } from 'node:fs/promises';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { RunOptions } from './support/run.ts';
import { checkContainers, World, type Case } from './support/world.ts';

let world: World;
let good: Case;
let set: string;
beforeAll(async () => {
  world = await World.create();
  good = await world.case();
  expect((await good.run('create')).code).toBe(0);
  set = (await good.sets())[0] ?? '';
  // What is refused below was good before.
  expect((await good.run('check')).code).toBe(0);
});
afterAll(() => world?.close());

async function flip(path: string, at?: number): Promise<void> {
  const file = await open(path, 'r+');
  const position = at ?? Math.floor((await file.stat()).size / 2);
  const { buffer } = await file.read(Buffer.alloc(1), 0, 1, position);
  await file.write(Buffer.from([(buffer[0] ?? 0) ^ 1]), 0, 1, position);
  await file.close();
}
interface Refusal {
  readonly change?: (inSet: (name: string) => string, it: Case) => Promise<void>;
  readonly message: string | RegExp;
  readonly args?: () => string[];
  readonly options?: RunOptions;
}
const firstFile = async (it: Case) =>
  join(it.folder, 'files', (await it.storedFiles())[0] ?? 'none');

const cases: Record<string, Refusal> = {
  '(a) another key': {
    options: { env: { BACKUP_KEY: randomBytes(32).toString('base64') } },
    message: /made with another key \(needs [0-9a-f]{16}, given [0-9a-f]{16}\)/,
  },
  '(b) a changed manifest': {
    change: (inSet) => flip(inSet('manifest.enc')),
    message: 'the manifest is damaged or was altered',
  },
  '(b) no manifest': {
    change: (inSet) => rm(inSet('manifest.enc')),
    message: 'the backup is incomplete (manifest.enc)',
  },
  '(c) a changed dump': {
    change: (inSet) => flip(inSet('geo.dump.enc')),
    message: 'geo.dump.enc is damaged or was altered',
  },
  '(c) a changed stored file': {
    change: async (_, it) => flip(await firstFile(it)),
    message: /[0-9a-f]{32}\.enc is damaged or was altered/,
  },
  'a cut dump': {
    change: async (inSet) =>
      truncate(inSet('media.dump.enc'), (await stat(inSet('media.dump.enc'))).size - 1),
    message: 'media.dump.enc is damaged or was altered',
  },
  '(d) a deleted stored file': {
    change: async (_, it) => rm(await firstFile(it)),
    message: /the backup is incomplete \([0-9a-f]{32}\.enc\)/,
  },
  '(e) two dumps with swapped names': {
    change: async (inSet) => {
      await rename(inSet('geo.dump.enc'), inSet('x'));
      await rename(inSet('media.dump.enc'), inSet('geo.dump.enc'));
      await rename(inSet('x'), inSet('media.dump.enc'));
    },
    message: 'geo.dump.enc is damaged or was altered',
  },
  '(f) a partial set': {
    change: (inSet) =>
      cp(inSet('.'), `${inSet('.').replace(/\/$/, '')}.partial`, { recursive: true }),
    args: () => ['--set', `${set}.partial`],
    message: 'the backup is incomplete',
  },
};

test.each(Object.entries(cases))(
  'AC-04 NFR-07: refused, set named, no container: %s',
  async (_, { change, message, args = () => [], options }) => {
    const it = await good.copy();
    await change?.((name) => join(it.folder, 'sets', set, name), it);
    const running = await it.start(['check', ...args()], options);
    const { code, output } = await running.done;
    expect(output).toMatch(/^Refused: /m);
    if (typeof message === 'string') expect(output).toContain(message);
    else expect(output).toMatch(message);
    expect(output).toContain(`Set ${set}`);
    expect(code).toBe(1);
    expect((await running.shim.calls()).filter((call) => call.startsWith('run '))).toEqual([]);
    expect(await checkContainers(await it.folderId())).toEqual([]);
  },
);

test.each(['../..', '/etc', 'latest', '20261227T101500Z/../x', ''])(
  'AC-04 4.5: --set %j exits 2',
  async (name) => {
    const { code, output } = await good.run(['check', '--set', name]);
    expect(output).toContain('--set must be the name of a backup');
    expect(code).toBe(2);
  },
);

test('AC-04 4.5: a set that is not there exits 2, and the named one is checked', async () => {
  const missing = await good.run(['check', '--set', '20200101T000000Z']);
  expect(missing.output).toContain('There is no backup 20200101T000000Z');
  expect(missing.code).toBe(2);
  expect((await good.run(['check', '--set', set])).code).toBe(0);
});
