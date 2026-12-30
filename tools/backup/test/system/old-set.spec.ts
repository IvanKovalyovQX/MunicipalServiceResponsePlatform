import { randomBytes } from 'node:crypto';
import { cp, mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { BackupKey, ROLES } from '../../src/domain/crypto.ts';
import { unsealText } from '../../src/adapters/sealed-files.ts';
import { DATABASES, OLD_DATABASES } from '../../src/domain/databases.ts';
import type { Manifest } from '../../src/domain/manifest.ts';
import { until } from '../support/containers.ts';
import { MIGRATE } from '../support/data-d.ts';
import { makeOldF, oldTool } from '../support/old-code.ts';
import { Running, type RunOptions } from '../support/run.ts';
import { sqlOf } from '../support/scenario.ts';
import { factsIn, factsOfF, NO_FACTS, type DataF } from '../support/statistics.ts';
import { SystemWorld, type Side } from '../support/system.ts';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.now();
const ago = (days: number) => new Date(NOW - days * DAY);
const FACTS = { closings: 3, isComplete: true, isRead: true };

let world: SystemWorld;
let source: Side;
let old: string;
let f: DataF;
let backups: string;
const backupKey = randomBytes(32).toString('base64');
const totp = { key: randomBytes(32).toString('base64url'), id: '1' };
/** Sets of six databases, aged 45 and 2 days. */
let [oldest, recent] = ['', ''];
const tools = new Set<Running>();

async function tool(
  { env }: Side,
  args: readonly string[],
  { folder = backups, ...options }: RunOptions & { folder?: string } = {},
) {
  const settings = {
    ...{ ...env, BACKUP_DIR: folder, BACKUP_KEY: backupKey, BACKUP_CHECK_MEMORY_MB: '1024' },
    BACKUP_POSTGRES_CONTAINER: world.parts.postgres.name,
  };
  const envFile = `TOTP_ENCRYPTION_KEY=${totp.key}\nTOTP_KEY_ID=${totp.id}\n`;
  const running = await Running.start(world.folder, args, settings, world.ports, {
    ...{ envFile, ...options },
  });
  tools.add(running);
  return running.done;
}
async function must(side: Side, args: readonly string[], options?: Parameters<typeof tool>[2]) {
  const { code, output } = await tool(side, args, options);
  expect(code, output).toBe(0);
  return output;
}
const newest = async (folder = backups) =>
  (await readdir(join(folder, 'sets'))).sort().at(-1) ?? '';
async function manifestOf(set: string, folder = backups): Promise<Manifest> {
  const key = new BackupKey(Buffer.from(backupKey, 'base64'));
  const path = join(folder, 'sets', set, 'manifest.enc');
  return JSON.parse(await unsealText(path, key, ROLES.manifest(set))) as Manifest;
}
const verified = (side: Side, set: string, folder?: string) =>
  until(
    'verify says "Verified"',
    async () => {
      const { code, output } = await tool(side, ['verify', '--set', set], {
        ...(folder && { folder }),
      });
      return code === 0 && output;
    },
    300_000,
  );

beforeAll(async () => {
  world = await SystemWorld.create();
  backups = join(world.folder, 'backups');
  await mkdir(backups, { mode: 0o700 });
  source = await world.side('src', totp);
  old = await oldTool(world);
  f = await makeOldF(old, source, world);
  for (const days of [45, 2]) {
    const now = ago(days);
    await must(source, ['create'], { tool: old, now });
    await must(source, ['check'], { tool: old, now });
  }
  [oldest = '', recent = ''] = (await readdir(join(backups, 'sets'))).sort();
}, 600_000);
afterAll(async () => {
  await Promise.all([...tools].map((it) => it.stop()));
  await world?.close();
});

test('AC-05 (the data): the old code has made version 1 with six databases', async () => {
  for (const set of [oldest, recent]) {
    const { version, databases } = await manifestOf(set);
    expect(version).toBe(1);
    expect(Object.keys(databases)).toEqual([...OLD_DATABASES]);
    expect(await readdir(join(backups, 'sets', set))).toContain('checked.enc');
  }
});

test('AC-05 D-03 D-08: a backup of six databases is checked, restored and built up, and becomes one of seven', async () => {
  // The other test needs its folder as it is.
  const folder = join(world.folder, 'own-backups');
  await cp(backups, folder, { recursive: true });
  const checked = await must(source, ['check', '--set', recent], { folder });
  expect(checked).toContain('PASS Databases (6 restored)');

  const target = await world.side('five', totp, source);
  const sql = sqlOf(target);
  const input = `${recent}\n`;
  const output = await must(target, ['restore', '--set', recent], { folder, input });
  expect(output).toContain('Made analytics new: this backup was made before it existed');
  expect(await factsIn(sql)).toEqual(NO_FACTS);
  const early = await tool(target, ['verify', '--set', recent], { folder });
  expect(early.output).toContain('the statistics are still being built');
  expect(early.code).toBe(1);

  await target.processes.startAll();
  expect(await verified(target, recent, folder)).toContain(
    'the statistics agree with 5 complaints',
  );
  expect(await factsIn(sql)).toMatchObject({ complaints: factsOfF(f), ...FACTS });

  await must(target, ['create'], { folder });
  const made = await newest(folder);
  expect(made > recent).toBe(true);
  expect(Object.keys((await manifestOf(made, folder)).databases)).toEqual([...DATABASES]);
  expect(await must(target, ['check', '--set', made], { folder })).toContain(
    'PASS Databases (7 restored)',
  );
  await target.processes.stopAll();
}, 420_000);

test('AC-06 PRV-07 D-03: old and new backups work together', async () => {
  const { sql } = { sql: sqlOf(source) };
  for (const name of DATABASES) {
    await MIGRATE[name](source.env[`${name.toUpperCase()}_DATABASE_URL`] ?? '');
  }
  const [resident] = await sql<{ id: string }>('identity', 'SELECT id FROM citizen');
  const A = resident?.id ?? '';
  await sql(
    'identity',
    `UPDATE citizen SET deleted_at = $2, email = NULL, locale = NULL, created_at = NULL WHERE id = $1`,
    [A, ago(1.5)],
  );
  await must(source, ['create'], { now: ago(1) });
  const young = await newest();
  expect(young > recent).toBe(true);
  expect((await manifestOf(young)).version).toBe(2);

  expect(await must(source, ['check'], { now: new Date(NOW) })).toContain(`Checking ${young}`);
  await must(source, ['prune'], { now: new Date(NOW) });
  expect((await readdir(join(backups, 'sets'))).sort()).toEqual([recent, young]);

  const target = await world.side('six', totp, source);
  const input = `${recent}\n`;
  const output = await must(target, ['restore', '--set', recent], { input });
  expect(output).toContain(`Deleted accounts are taken from ${young}`);
  expect(output).toContain(
    'Deleted accounts: 1 on the list, 1 erased again, 0 unknown to this backup',
  );
  const there = sqlOf(target);
  const linked = 'SELECT count(*)::int AS n FROM complaint WHERE author_id = $1';
  expect(await there('complaint', linked, [A])).toEqual([{ n: 5 }]);
  await target.processes.startAll();
  expect(await verified(target, recent)).toContain(
    'Verified: 1 deleted accounts are unlinked, no file hangs, the statistics agree with 5 complaints',
  );
  expect(await there('complaint', linked, [A])).toEqual([{ n: 0 }]);
}, 420_000);
