import { existsSync } from 'node:fs';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import type { Env } from 'backup/test/support/targets.ts';
import { openMaps } from './maps.ts';
import { orchestrate, type Stage } from './orchestrate.ts';
import { Programs } from './programs.ts';
import { healthyMap } from './stand-in.ts';

let folder = '';
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), 'speed-build-'));
});
afterAll(() => rm(folder, { recursive: true, force: true }));
const file = (name: string) => join(folder, name);
const target = () => ({
  ...{ gateway: 'http://127.0.0.1:9', storage: 'http://127.0.0.1:8', tilesPort: 7 },
  ...{ ports: new Set<number>(), file },
});

test('stage1-speed AC-05 a failed build measures nothing, an old dist is not used', async () => {
  const measure = vi.fn(() => Promise.resolve(healthyMap()));
  const programs = { measure } as unknown as Pick<Programs, 'measure'>;
  const stages = (build: () => Promise<void>): Stage[] => [
    { name: 'preparation', isNeeded: true, run: () => build().then(() => []) },
    {
      ...{ name: 'map', isNeeded: false },
      run: () => openMaps(programs, target(), () => undefined).then(() => []),
    },
  ];
  const none = () => Promise.resolve([]);
  const failed = await orchestrate(
    stages(() => Promise.reject(new Error('not built'))),
    none,
  );
  expect(failed.reasons).toEqual(['preparation: not built']);
  expect(measure).not.toHaveBeenCalled();

  expect(
    (
      await orchestrate(
        stages(() => Promise.resolve()),
        none,
      )
    ).reasons,
  ).toEqual([]);
  expect(measure).toHaveBeenCalledTimes(2);
  for (const [, , env] of measure.mock.calls as unknown as [string, string, Env][]) {
    expect(env.BUILD_DIR).toBe(file('citizen-web'));
  }
});

test('stage1-speed AC-05 a build that cannot be written fails, and one that can has the page', async () => {
  const programs = new Programs();
  await writeFile(file('taken'), '');
  await expect(programs.build(join(file('taken'), 'app'))).rejects.toThrow('was not built');
  await programs.build(file('app'));
  expect(existsSync(file('app/index.html'))).toBe(true);
  expect((await readdir(file('app/assets'))).length).toBeGreaterThan(0);
}, 120_000);

test('stage1-speed AC-03 a program that ends well without figures fails', async () => {
  const programs = new Programs();
  const run = async (name: string, code: string) => {
    await writeFile(file(name), code);
    return programs.measure<object>(file(name), file(`${name}.json`), {}, new Set());
  };
  const write = "import { writeFileSync } from 'node:fs'; writeFileSync(process.env.RESULT_FILE,";
  expect(await run('good.mjs', `${write} '{"a":1}');`)).toEqual({ a: 1 });
  await expect(run('silent.mjs', 'process.exit(0);')).rejects.toThrow('wrote no figures');
  // Figures of an earlier run are not taken for new ones.
  await writeFile(file('silent.mjs.json'), '{"a":1}');
  await expect(run('silent.mjs', 'process.exit(0);')).rejects.toThrow('wrote no figures');
}, 60_000);

test('stage1-speed AC-06 stopping ends a program that is still running', async () => {
  const programs = new Programs();
  await writeFile(file('endless.mjs'), 'setInterval(() => {}, 1000);');
  const running = programs.run(file('endless.mjs'));
  await programs.stop();
  expect((await running).code).not.toBe(0);
}, 20_000);
