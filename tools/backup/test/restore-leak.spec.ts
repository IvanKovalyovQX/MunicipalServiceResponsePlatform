import { spawnSync } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { docker, until } from './support/containers.ts';
import { CANARY } from './support/data-d.ts';
import { findIn, inspectFolder } from './support/needles.ts';
import { checkedSet, leftOn, programsOf } from './support/restored.ts';
import type { Running } from './support/run.ts';
import { StatisticsService } from './support/statistics.ts';
import { checkContainers, World, type Case } from './support/world.ts';

let world: World;
let source: Case;
let set: string;
beforeAll(async () => {
  world = await World.create({ hasBroker: true });
  source = await world.case();
  set = await checkedSet(source);
});
afterAll(() => world?.close());

const serverLog = () => {
  const { stdout, stderr } = spawnSync('docker', ['logs', world.postgres.id], { encoding: 'utf8' });
  return stdout + stderr;
};
/** Everything that one run has written or started, and the log of the server. */
async function leaksOf(it: Case, running: Running): Promise<string[]> {
  const { needles } = world;
  expect(await readdir(`${running.folder}/tmp`)).toEqual([]);
  const environments = await running.shim.environments();
  return [
    ...(await inspectFolder(it.folder, needles, { mustBeEncrypted: true })),
    ...findIn('the output', running.output, needles),
    ...findIn('arguments', (await running.shim.calls()).join('\n'), needles),
    ...findIn('an environment', environments, needles),
    ...findIn('the log of the server', serverLog(), needles),
  ];
}

test('AC-NFR-01 invariant 8: a restore and a verify show no canary, key or password', async () => {
  const target = await world.target(source);
  const holds = [
    { match: '-d identity', action: 'hold' as const },
    { match: '--dbname=msrp_restore_media', action: 'hold' as const },
  ];
  const running = await target.startRestore(set, { rules: holds });
  await running.shim.arrived('-d identity');
  const [id = ''] = await checkContainers(await target.folderId());
  const settings = await docker('inspect', id);
  expect(settings).toContain('"NetworkMode": "none"');
  expect(findIn('docker inspect', settings, world.needles)).toEqual([]);
  expect(await leaksOf(target, running)).toEqual([]);
  await running.shim.release('-d identity');
  await running.shim.arrived('--dbname=msrp_restore_media');
  expect(await leaksOf(target, running)).toEqual([]);
  await running.shim.release('--dbname=msrp_restore_media');
  expect((await running.done).code, running.output).toBe(0);
  expect(await leaksOf(target, running)).toEqual([]);
  // The search can find: the programs were started with an environment, and the data is there.
  expect(await running.shim.environments()).toContain('PATH=');
  const rows = JSON.stringify(await target.data.sql('identity', 'SELECT email, name FROM staff'));
  expect(findIn('rows', rows, world.needles)).toEqual(['staffName in rows']);

  const service = await StatisticsService.beside(target);
  try {
    await service.start(target);
  } finally {
    await service.close();
  }
  expect(findIn('the log of analytics-service', service.output, world.needles)).toEqual([]);
  const verified = await target.start(['verify', '--set', set]);
  expect((await verified.done).code, verified.output).toBe(0);
  expect(await leaksOf(target, verified)).toEqual([]);

  const refused = await target.startRestore(set);
  expect((await refused.done).code).toBe(2);
  expect(await leaksOf(target, refused)).toEqual([]);
});

test('AC-NFR-01 invariant 8: an interrupted restore shows no canary, key or password', async () => {
  const target = await world.target(source);
  const match = '--dbname=msrp_restore_complaint';
  const running = await target.startRestore(set, { rules: [{ match, action: 'stall' }] });
  await running.shim.arrived(match);
  await until('pg_restore at work', async () => (await programsOf(world, 'pg_restore')) > 0);
  running.signal('SIGTERM');
  const { code, output } = await running.done;
  expect(output).toContain('Interrupted: restoring complaint. The restore is not finished');
  expect(code).toBe(1);
  expect(await leaksOf(target, running)).toEqual([]);
});

test('AC-NFR-01 5.4: create gives its keys to no other program', async () => {
  const running = await source.start('create');
  expect((await running.done).code).toBe(0);
  const environments = await running.shim.environments();
  // `git` and `docker` were both started, each with a small environment.
  expect(environments.match(/^PATH=/gm)?.length).toBeGreaterThan(6);
  expect(findIn('an environment', environments, world.needles)).toEqual([]);
  expect(environments).not.toMatch(/BACKUP_KEY|TOTP_ENCRYPTION_KEY|S3_SECRET_KEY|DATABASE_URL/);
});

test('AC-NFR-01 5.3: a row that the server refuses is in no output and in no log', async () => {
  const it = await world.case();
  // Good in the check, where this role does not exist.
  await it.data.sql(
    'complaint',
    `CREATE FUNCTION bk_ok(value text) RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS
     'BEGIN RETURN NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = ''bk_poison''); END'`,
  );
  await it.data.sql('complaint', 'ALTER TABLE complaint ADD CHECK (public.bk_ok(description))');
  const name = await checkedSet(it);
  await world.administer('CREATE ROLE bk_poison');
  const target = await world.target(it);
  const running = await target.startRestore(name);
  const { code, output } = await running.done;
  expect(output).toContain('complaint does not restore: table public.complaint');
  expect(output).toContain('The restore is not finished');
  expect(code).toBe(1);
  expect(await leaksOf(target, running)).toEqual([]);
  expect(await leftOn(world)).toContain('msrp_restore_complaint (closed)');

  // The same without our settings does write the row into the log, so the search can find it.
  await world.administer('CREATE DATABASE by_hand');
  const args = ['exec', '-i', world.postgres.id, 'pg_restore', '-U', world.postgres.user];
  const raw = spawnSync('docker', [...args, '-d', 'by_hand'], {
    input: await it.dump('complaint'),
  });
  expect(raw.stderr.toString()).toContain(CANARY.text);
  await world.administer('DROP ROLE bk_poison');
  const again = await target.restore(name);
  expect(again.code, again.output).toBe(0);
});
