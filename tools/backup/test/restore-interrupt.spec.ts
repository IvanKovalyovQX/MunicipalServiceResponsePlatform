import { PutObjectCommand } from '@aws-sdk/client-s3';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { allRows, objectsOf } from './support/compare.ts';
import { until } from './support/containers.ts';
import { withPool } from './support/data-d.ts';
import { DatabaseGate, StorageGate } from './support/gates.ts';
import {
  checkedSet,
  expectClosed,
  expectNothingLeft,
  leftOn,
  programsOf,
} from './support/restored.ts';
import type { Env, Running } from './support/run.ts';
import { objectKeys, World, type Case, type Target } from './support/world.ts';

let world: World;
let source: Case;
let [set, other] = ['', ''];
let clean: Awaited<ReturnType<typeof stateOf>>;
/** Every restore of this file happens at the same moment, so that the results can be compared. */
const now = new Date(Date.now() + 3_600_000);

const stateOf = async ({ data }: Target) => ({
  rows: await allRows(data.urls),
  media: await objectsOf(world.minio.s3, data.buckets.media),
  tiles: await objectsOf(world.minio.s3, data.buckets.tiles),
});

beforeAll(async () => {
  world = await World.create({ hasBroker: true });
  source = await world.case();
  set = await checkedSet(source);
  // Another backup, with a photo more and one less.
  await source.data.addPhoto();
  await source.data.sql('media', 'DELETE FROM media WHERE id = $1', [world.d.unattached]);
  other = await checkedSet(source);
  const target = await world.target(source);
  const { code, output } = await target.restore(set, { now });
  expect(code, output).toBe(0);
  clean = await stateOf(target);
  expect(Object.keys(clean.media ?? {}).length).toBeGreaterThan(4);
});
afterAll(() => world?.close());

/** The same command again gives what a restore without an interruption gives. */
async function expectRepeat(target: Target): Promise<void> {
  const { code, output } = await target.restore(set, { now });
  expect(output).toContain(`An unfinished restore of ${set} is there. It is started again`);
  expect(code, output).toBe(0);
  expect(await stateOf(target)).toEqual(clean);
  await expectNothingLeft(target);
}

async function kill(running: Running): Promise<void> {
  running.signal('SIGKILL');
  expect((await running.done).code).toBeNull();
}

test.each(['SIGTERM', 'SIGINT'] as const)(
  'AC-09 NFR-07: (a) %s while a database is restored ends with 1 and can be repeated',
  async (signal) => {
    const target = await world.target(source);
    const match = '--dbname=msrp_restore_complaint';
    const running = await target.startRestore(set, { now, rules: [{ match, action: 'stall' }] });
    await running.shim.arrived(match);
    await until('pg_restore at work', async () => (await programsOf(world, 'pg_restore')) > 0);
    running.signal(signal);
    const { code, output } = await running.done;
    expect(output).toContain(
      'Interrupted: restoring complaint. The restore is not finished. Run the same command again',
    );
    expect(code).toBe(1);
    await until('pg_restore is gone', async () => (await programsOf(world, 'pg_restore')) === 0);
    await expectClosed(target);
    await expectRepeat(target);
  },
);

async function killedWhileCopying(target: Target): Promise<void> {
  const gate = await StorageGate.open(world.minio.port, `${world.d.evidence}/1/file`, 'PUT');
  world.ports.add(gate.port);
  const env = { S3_ENDPOINT: `http://127.0.0.1:${gate.port}` };
  const running = await target.startRestore(set, { now, env });
  await gate.gate.arrived(1, 60_000);
  await kill(running);
  gate.gate.discard();
  await gate.close();
}

test('AC-09 NFR-07: (b) SIGKILL while files are copied; an object of somebody else is never removed', async () => {
  const target = await world.target(source);
  await killedWhileCopying(target);
  await expectClosed(target);

  const Bucket = target.data.buckets.media;
  const { s3 } = world.minio;
  const own = await objectKeys(s3, Bucket);
  await s3.send(new PutObjectCommand({ Bucket, Key: 'foreign', Body: 'x' }));
  const left = await leftOn(world);
  const refused = await target.restore(set, { now });
  expect(refused.output).toContain(`Refused: the target is not empty (${Bucket})`);
  expect(refused.code).toBe(2);
  expect(await objectKeys(s3, Bucket)).toEqual([...own, 'foreign'].sort());
  expect(await leftOn(world)).toEqual(left);

  const { DeleteObjectCommand } = await import('@aws-sdk/client-s3');
  await s3.send(new DeleteObjectCommand({ Bucket, Key: 'foreign' }));
  await expectRepeat(target);
});

test('AC-09 P-5: another backup can follow an unfinished restore, and nothing of the first one stays', async () => {
  const target = await world.target(source);
  await killedWhileCopying(target);
  const { code, output } = await target.restore(other, { now });
  expect(output).toContain(`An unfinished restore of ${set} is there`);
  expect(code, output).toBe(0);
  const { s3 } = world.minio;
  const keys = await objectKeys(s3, target.data.buckets.media);
  expect(keys).toEqual(
    (await source.manifest(other)).files
      .filter(({ bucket }) => bucket === source.data.buckets.media)
      .map(({ key }) => key)
      .sort(),
  );
  expect(keys.some((key) => key.startsWith(world.d.unattached))).toBe(false);
  await expectNothingLeft(target);
});

/** Stops the restore for good right before the server gets this statement. */
async function killedBefore(target: Target, statement: string): Promise<void> {
  const gate = await DatabaseGate.open(world.postgres.port, statement);
  world.ports.add(gate.port);
  const env: Env = target.behind(gate.port);
  const running = await target.startRestore(set, { now, env });
  await gate.gate.arrived(1, 60_000);
  await kill(running);
  await gate.close();
}

test('AC-09 NFR-07: (c) SIGKILL when four of six databases have their names', async () => {
  const target = await world.target(source);
  await killedBefore(target, `RENAME TO "${target.name}_media"`);
  const left = await leftOn(world);
  for (const name of ['complaint', 'identity', 'catalog', 'geo']) {
    expect(left).toContain(`${target.name}_${name} (closed)`);
  }
  expect(left).toContain('msrp_restore_media (closed)');
  expect(left).toContain('msrp_restore_notification (closed)');
  await expectClosed(target);
  await expectRepeat(target);
});

test('AC-09 NFR-07: (d) SIGKILL when all six have their names and two are open: the repeat only opens the rest', async () => {
  const target = await world.target(source);
  await killedBefore(target, `"${target.name}_catalog" WITH ALLOW_CONNECTIONS true`);
  await expectClosed(target);
  // Work of somebody in a database that is open already.
  await withPool(target.data.urls.complaint, (pool) => pool.query('CREATE TABLE by_hand (id int)'));
  const { code, output } = await target.restore(set, { now, input: '' });
  expect(output).toContain(
    `Backup ${set} was already restored completely. Its databases are open now`,
  );
  expect(output).not.toContain('Type the name');
  expect(code, output).toBe(0);
  expect(await target.data.sql('complaint', 'SELECT count(*)::int AS n FROM by_hand')).toEqual([
    { n: 0 },
  ]);
  await target.data.sql('complaint', 'DROP TABLE by_hand');
  expect(await stateOf(target)).toEqual(clean);
  await expectNothingLeft(target);
});

test('AC-09 AC-02: an interruption at the question changes nothing', async () => {
  const target = await world.target(source);
  const running = await target.start(['restore', '--set', set]);
  await until('the question', () => Promise.resolve(running.output.includes('Type the name')));
  running.signal('SIGINT');
  const { code, output } = await running.done;
  expect(output).toContain('Interrupted: waiting for the name of the backup. Nothing was finished');
  expect(code).toBe(1);
  expect(await leftOn(world)).toEqual([]);
});
