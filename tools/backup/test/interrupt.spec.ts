import { readdir } from 'node:fs/promises';
import pg from 'pg';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { docker, until } from './support/containers.ts';
import { withPool } from './support/data-d.ts';
import { StorageGate } from './support/gates.ts';
import type { Running } from './support/run.ts';
import { World, type Case } from './support/world.ts';

let world: World;
beforeAll(async () => {
  world = await World.create();
});
afterAll(() => world?.close());

const later = () => new Date(Date.now() + 5_000);
const names = async (it: Case) => (await readdir(it.folder)).sort();
const CLEAN = ['.msrp-backup', 'files', 'sets'];

/** A create that waits for the bytes of a new photo. */
async function copying(it: Case): Promise<{ running: Running; gate: StorageGate }> {
  const photo = await it.data.addPhoto();
  const gate = await StorageGate.open(world.minio.port, `${photo}/1/file`);
  world.ports.add(gate.port);
  const env = { S3_ENDPOINT: `http://127.0.0.1:${gate.port}` };
  const running = await it.start('create', { env, now: later() });
  await gate.gate.arrived(1, 20_000);
  return { running, gate };
}
/** Programs with this name in the container of the server. */
const programs = async (name: string) =>
  docker(
    ...['exec', world.postgres.id, 'sh', '-c'],
    `for p in /proc/[0-9]*; do tr '\\0' ' ' < $p/cmdline 2>/dev/null; echo; done | grep -c '^[^ ]*${name} ' || true`,
  );

test('AC-07 NFR-07: a second create, check or prune exits 2 and changes nothing', async () => {
  const it = await world.case();
  expect((await it.run('create')).code).toBe(0);
  const { running, gate } = await copying(it);
  const before = [await names(it), await it.sets(), await it.storedFiles()];
  expect(before[1]).toHaveLength(2);
  for (const command of ['create', 'check', 'prune']) {
    const { code, output } = await it.run(command);
    expect(output, command).toContain('Another backup command is running');
    expect(code, command).toBe(2);
  }
  expect([await names(it), await it.sets(), await it.storedFiles()]).toEqual(before);
  gate.gate.release();
  expect((await running.done).code).toBe(0);
  await gate.close();
  expect(await it.sets()).toHaveLength(2);
});

test.each(['SIGTERM', 'SIGINT'] as const)(
  'AC-07 NFR-07: %s while copying leaves no set, partial set or lock',
  async (signal) => {
    const it = await world.case();
    const { running, gate } = await copying(it);
    expect(await names(it)).toContain('.lock');
    expect(await it.sets()).toEqual([expect.stringMatching(/\.partial$/)]);
    running.signal(signal);
    const { code, output } = await running.done;
    await gate.close();
    expect(output).toContain('Interrupted: copying the photos and videos');
    expect(code).toBe(1);
    expect(await names(it)).toEqual(CLEAN);
    expect(await it.sets()).toEqual([]);
    expect(await it.storedFiles()).toEqual([]);
  },
);

test.each(['SIGTERM', 'SIGINT', 'SIGKILL'] as const)(
  'AC-07 NFR-07: %s while pg_dump waits for a lock leaves no pg_dump on the server',
  async (signal) => {
    const it = await world.case();
    const match = `--dbname=${new URL(it.data.urls.complaint).pathname.slice(1)}`;
    const running = await it.start('create', { rules: [{ match, action: 'hold' }] });
    // The rows are counted, so the snapshot already holds its locks.
    await running.shim.arrived(match);
    const locker = new pg.Client({ connectionString: it.data.urls.complaint });
    locker.on('error', () => undefined);
    await locker.connect();
    const locked = locker
      .query('BEGIN; LOCK TABLE complaint IN ACCESS EXCLUSIVE MODE')
      .catch(() => null);
    const ask = (text: string) =>
      withPool(it.data.urls.complaint, async (pool) => (await pool.query(text)).rowCount ?? 0);
    const waiting = `SELECT 1 FROM pg_stat_activity
      WHERE datname = current_database() AND wait_event_type = 'Lock'`;
    await until('the lock waits', async () => (await ask(waiting)) === 1, 20_000);
    await running.shim.release(match);
    const dumping = `${waiting} AND application_name = 'pg_dump'`;
    await until('pg_dump waits', async () => (await ask(dumping)) === 1, 20_000);
    expect(await programs('pg_dump')).toBe('1');

    running.signal(signal);
    const { code } = await running.done;
    if (signal !== 'SIGKILL') expect(code).toBe(1);
    await until('pg_dump is gone', async () => (await programs('pg_dump')) === '0', 5_000);
    const left = `SELECT 1 FROM pg_stat_activity
      WHERE datname = current_database() AND application_name IN ('pg_dump', 'msrp-backup')`;
    await until('its connections are gone', async () => (await ask(left)) === 0, 5_000);
    await locker.end();
    await locked;
    if (signal !== 'SIGKILL') {
      expect(await names(it)).toEqual(CLEAN);
      expect(await it.sets()).toEqual([]);
    }
  },
);

test('AC-07 NFR-07: after SIGKILL the check takes the older set and create takes over the lock', async () => {
  const it = await world.case();
  expect((await it.run('create')).code).toBe(0);
  const [finished = ''] = await it.sets();
  const { running, gate } = await copying(it);
  running.signal('SIGKILL');
  await running.done;
  await gate.close();
  expect(await names(it)).toContain('.lock');
  const leftovers = await it.sets();
  expect(leftovers).toEqual([finished, expect.stringMatching(/\.partial$/)]);

  const checked = await it.run('check');
  expect(checked.output).toContain('did not end properly. Its lock is removed');
  expect(checked.output).toContain(`Checking ${finished}`);
  expect(checked.code).toBe(0);

  const again = await it.run('create', { now: new Date(Date.now() + 60_000) });
  expect(again.output).toContain(`Removed the unfinished backup ${leftovers[1]}`);
  expect(again.code).toBe(0);
  const sets = await it.sets();
  expect(sets).toHaveLength(2);
  expect(sets.filter((name) => name.endsWith('.partial'))).toEqual([]);
  expect(await names(it)).toEqual(CLEAN);
});
