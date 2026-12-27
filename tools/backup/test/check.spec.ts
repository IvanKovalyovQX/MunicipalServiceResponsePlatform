import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { DATABASES, POSTGRES_IMAGE } from '../src/domain/databases.ts';
import { docker, PREFIX, removeContainer, until } from './support/containers.ts';
import { withPool } from './support/data-d.ts';
import { allPassBut, verdicts } from './support/lines.ts';
import { checkContainers, objectKeys, World, type Case } from './support/world.ts';

let world: World;
/** With one good set. */
let good: Case;
let other: string;
beforeAll(async () => {
  world = await World.create();
  good = await world.case();
  expect((await good.run('create')).code).toBe(0);
  // A check of another folder, for example.
  other = await docker(
    ...['run', '-d', '--name', `${PREFIX}${world.id}-other`, '--label', 'msrp.backup.folder=other'],
    ...['--network', 'none', '--entrypoint', 'sleep', POSTGRES_IMAGE, '600'],
  );
});
afterAll(async () => {
  if (other) await removeContainer(other);
  await world?.close();
});

const isRunning = async (id: string) =>
  (await docker('inspect', '-f', '{{.State.Running}}', id)) === 'true';
const contentOf = async (it: Case) => ({
  rows: await Promise.all(
    DATABASES.map((name) =>
      withPool(it.data.urls[name], async (pool) => {
        const { rows } = await pool.query<{ name: string }>(
          `SELECT schemaname || '.' || relname AS name FROM pg_stat_user_tables ORDER BY 1`,
        );
        const counts: unknown[] = [];
        for (const { name: table } of rows) {
          const { rows: found } = await pool.query<{ count: string }>(
            `SELECT count(*) FROM ${table}`,
          );
          counts.push(table, found[0]?.count);
        }
        return counts;
      }),
    ),
  ),
  media: await objectKeys(world.minio.s3, it.data.buckets.media),
  tiles: await objectKeys(world.minio.s3, it.data.buckets.tiles),
});

test('AC-02 NFR-07: every proof passes in an isolated container, and the source stays as it was', async () => {
  const it = await good.copy();
  const before = await contentOf(it);
  const running = await it.start('check', { rules: [{ match: 'pg_restore', action: 'hold' }] });
  await running.shim.arrived('pg_restore');

  const [id = ''] = await checkContainers(await it.folderId());
  const [facts] = JSON.parse(await docker('inspect', id)) as {
    Config: { Image: string };
    Mounts: unknown[];
    HostConfig: Record<string, unknown> & { LogConfig: { Type: string } };
  }[];
  expect(facts?.Config.Image).toBe(POSTGRES_IMAGE);
  expect(facts?.Mounts).toEqual([]);
  expect(facts?.HostConfig).toMatchObject({
    ...{ NetworkMode: 'none', PortBindings: {}, Memory: 1024 ** 3, MemorySwap: 1024 ** 3 },
    ...{ Tmpfs: { '/var/lib/postgresql': 'rw,size=768m' }, LogConfig: { Type: 'none' } },
    ...{ Privileged: false, Binds: null },
  });
  await running.shim.release('pg_restore');

  const { code, output } = await running.done;
  expect(verdicts(output)).toEqual(allPassBut());
  expect(code).toBe(0);
  expect(output).toMatch(/^Checked in \d+ s$/m);
  expect(output).toMatch(/^Age of the data: \d+ (s|min)$/m);
  expect(output).not.toContain('WARNING');
  const [set = ''] = await it.sets();
  expect(existsSync(join(it.folder, 'sets', set, 'checked.enc'))).toBe(true);
  expect(await docker('ps', '-aq', '--no-trunc', '--filter', `id=${id}`)).toBe('');
  expect(await isRunning(other)).toBe(true);
  expect(await contentOf(it)).toEqual(before);
});

test('AC-02 D-3: data older than 24 hours prints a warning and passes', async () => {
  const it = await good.copy();
  const { code, output } = await it.run('check', { now: new Date(Date.now() + 25 * 3_600_000) });
  expect(output).toContain('WARNING: the data is older than 24 hours');
  expect(code).toBe(0);
});

test('AC-02 NFR-07: an empty system prints NOTHING TO CHECK, not PASS', async () => {
  const it = await world.case({ isEmpty: true });
  expect((await it.run('create')).code).toBe(0);
  const { code, output } = await it.run('check');
  const nothing = 'NOTHING TO CHECK';
  expect(verdicts(output)).toEqual(
    allPassBut({ Files: nothing, Map: nothing, Evidence: nothing, '2FA key': nothing }),
  );
  expect(output).toContain('There was nothing to check for: Files, Map, Evidence, 2FA key');
  expect(code).toBe(0);
});

test('AC-02 4.5: with no finished set the check exits 2', async () => {
  const it = await world.case({ isEmpty: true });
  const { code, output } = await it.run('check');
  expect(output).toContain('There is no finished backup');
  expect(code).toBe(2);
});

test('AC-07 NFR-07: SIGTERM during a restore removes the container', async () => {
  const it = await good.copy();
  const running = await it.start('check', { rules: [{ match: 'pg_restore', action: 'hold' }] });
  await running.shim.arrived('pg_restore');
  expect(await checkContainers(await it.folderId())).toHaveLength(1);
  running.signal('SIGTERM');
  await running.shim.release('pg_restore');
  const { code, output } = await running.done;
  expect(output).toContain('Interrupted');
  expect(code).toBe(1);
  expect(await checkContainers(await it.folderId())).toEqual([]);
  expect(existsSync(join(it.folder, '.lock'))).toBe(false);
});

test('AC-07 NFR-07: the next check removes a container left by SIGKILL, and only that one', async () => {
  const it = await good.copy();
  const killed = await it.start('check', { rules: [{ match: 'pg_restore', action: 'hold' }] });
  await killed.shim.arrived('pg_restore');
  killed.signal('SIGKILL');
  await killed.done;
  const [left = ''] = await checkContainers(await it.folderId());
  expect(await isRunning(left)).toBe(true);

  const { code, output } = await it.run('check');
  expect(output).toContain('Removed 1 containers of a check that did not end properly');
  expect(code).toBe(0);
  await until('the old container is gone', async () => {
    return (await checkContainers(await it.folderId())).length === 0;
  });
  expect(await isRunning(other)).toBe(true);
});

test('AC-07 NFR-07: a check of a copied folder leaves the running check of the original alone', async () => {
  const it = await good.copy();
  const running = await it.start('check', { rules: [{ match: 'pg_restore', action: 'hold' }] });
  await running.shim.arrived('pg_restore');
  const copy = await it.copy();
  // `cp` took the lock along. Its process is alive, but it does not hold the copy.
  await rm(join(copy.folder, '.lock'));
  expect(await copy.folderId()).toBe(await it.folderId());
  const second = await copy.run('check');
  expect(second.output).not.toContain('Removed 1 containers');
  expect(second.code).toBe(0);
  await running.shim.release('pg_restore');
  const { code, output } = await running.done;
  expect(verdicts(output)).toEqual(allPassBut());
  expect(code).toBe(0);
});
