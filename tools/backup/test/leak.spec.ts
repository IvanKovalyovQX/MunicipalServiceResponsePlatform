import { execFileSync, spawnSync } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { docker } from './support/containers.ts';
import { CANARY } from './support/data-d.ts';
import { findIn, inspectFolder } from './support/needles.ts';
import type { Running } from './support/run.ts';
import { checkContainers, World, type Case } from './support/world.ts';

let world: World;
let needles: Record<string, string | Buffer>;
beforeAll(async () => {
  world = await World.create();
});
afterAll(() => world?.close());

/** Everything that one run has written or started. */
async function leaksOf(it: Case, running: Running): Promise<string[]> {
  const temporary = `${running.folder}/tmp`;
  expect(await readdir(temporary)).toEqual([]);
  return [
    ...(await inspectFolder(it.folder, needles, { mustBeEncrypted: true })),
    ...findIn('the output', running.output, needles),
    ...findIn('arguments', (await running.shim.calls()).join('\n'), needles),
  ];
}
const REPOSITORY = new URL('../../..', import.meta.url);
const changedFiles = () =>
  execFileSync('git', ['status', '--porcelain', '-uall'], { cwd: REPOSITORY, encoding: 'utf8' });

test('AC-NFR-01 invariant 8: no canary, key or password in output, arguments, settings or files', async () => {
  const it = await world.case();
  const photo = await it.data.addPhoto();
  needles = { ...world.needles, photo: it.data.photos.get(photo)?.subarray(0, 1_000) ?? '' };
  const repository = changedFiles();
  // The search itself can find: the plain dump and the photo hold what is looked for.
  const media = `--dbname=${new URL(it.data.urls.media).pathname.slice(1)}`;
  const created = await it.start('create', { rules: [{ match: media, action: 'hold' }] });
  await created.shim.arrived(media);
  expect(await readdir(`${it.folder}/sets/${(await it.sets())[0]}`)).toContain('geo.dump.enc');
  expect(await leaksOf(it, created)).toEqual([]);
  await created.shim.release(media);
  expect((await created.done).code).toBe(0);
  expect(await leaksOf(it, created)).toEqual([]);
  expect(
    findIn(
      'dump',
      await it.data
        .sql('complaint', 'SELECT description FROM complaint')
        .then((rows) => JSON.stringify(rows)),
      needles,
    ),
  ).not.toEqual([]);

  const checked = await it.start('check', { rules: [{ match: '-d media', action: 'hold' }] });
  await checked.shim.arrived('-d media');
  const [id = ''] = await checkContainers(await it.folderId());
  const settings = await docker('inspect', id);
  expect(settings).toContain('"NetworkMode": "none"');
  expect(findIn('docker inspect', settings, needles)).toEqual([]);
  expect(spawnSync('docker', ['logs', id]).status).not.toBe(0);
  expect(await leaksOf(it, checked)).toEqual([]);
  await checked.shim.release('-d media');
  expect((await checked.done).code).toBe(0);
  expect(await leaksOf(it, checked)).toEqual([]);

  const pruned = await it.start('prune');
  expect((await pruned.done).code).toBe(0);
  expect(await leaksOf(it, pruned)).toEqual([]);
  expect(changedFiles()).toBe(repository);
});

test('AC-NFR-01 invariant 8: a failing pg_dump prints none of its words', async () => {
  const it = await world.case();
  const match = `--dbname=${new URL(it.data.urls.geo).pathname.slice(1)}`;
  const stderr = `pg_dump: error: (${CANARY.email}, ${CANARY.text}) ${it.data.urls.geo}`;
  const running = await it.start('create', { rules: [{ match, action: 'fail', stderr }] });
  const { code, output } = await running.done;
  expect(output).toContain('Failed: saving the database geo: exit code 1');
  expect(code).toBe(1);
  expect(await leaksOf(it, running)).toEqual([]);
  expect(await it.sets()).toEqual([]);
});

test('AC-NFR-01 invariant 8: a restore error on a canary row prints no row', async () => {
  const it = await world.case();
  const accept = (answer: boolean) =>
    `CREATE OR REPLACE FUNCTION bk_ok(value text) RETURNS boolean
     LANGUAGE sql IMMUTABLE AS 'SELECT ${answer}'`;
  await it.data.sql('complaint', accept(true));
  await it.data.sql('complaint', 'ALTER TABLE complaint ADD CHECK (bk_ok(description))');
  await it.data.sql('complaint', accept(false));
  expect((await it.run('create')).code).toBe(0);

  // The error of PostgreSQL itself does hold the row.
  await docker('exec', world.postgres.id, 'createdb', '-U', world.postgres.user, 'by_hand');
  const raw = spawnSync(
    'docker',
    ['exec', '-i', world.postgres.id, 'pg_restore', '-U', world.postgres.user, '-d', 'by_hand'],
    { input: await it.dump('complaint'), encoding: 'utf8' },
  );
  expect(raw.stderr).toContain(CANARY.text);

  const running = await it.start('check');
  const { code, output } = await running.done;
  expect(output).toContain('FAIL Databases: complaint does not restore: table public.complaint');
  expect(code).toBe(1);
  expect(await leaksOf(it, running)).toEqual([]);
  expect(await checkContainers(await it.folderId())).toEqual([]);
});
