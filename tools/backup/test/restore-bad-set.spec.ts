import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, rename, rm, truncate, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { TotpCipher } from 'identity-service/totp-cipher';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { seal } from '../src/adapters/sealed-files.ts';
import { BackupKey, ROLES } from '../src/domain/crypto.ts';
import { treeOf } from './support/compare.ts';
import { withPool } from './support/data-d.ts';
import { DatabaseGate, StorageGate } from './support/gates.ts';
import { checkedSet, expectClosed, leftOn } from './support/restored.ts';
import type { RunOptions } from './support/run.ts';
import { World, type Case } from './support/world.ts';

let world: World;
let good: Case;
let set: string;
beforeAll(async () => {
  world = await World.create({ hasBroker: true });
  good = await world.case();
  set = await checkedSet(good);
});
afterAll(() => world?.close());

const otherKey = randomBytes(32).toString('base64url');
const files = (it: Case) => join(it.folder, 'files');
const inSet = (it: Case, name: string) => join(it.folder, 'sets', set, name);
async function flip(path: string): Promise<void> {
  const bytes = await readFile(path);
  const middle = bytes.length >> 1;
  bytes[middle] = (bytes[middle] ?? 0) ^ 1;
  await writeFile(path, bytes);
}

/** Refused before the question, with nothing written to the target or to the backup folder. */
async function expectRefused(it: Case, wanted: string, code: number, options: RunOptions = {}) {
  const target = await world.target(it);
  const name = options.input?.trim() ?? (await it.sets()).at(-1) ?? '';
  const before = await treeOf(it.folder);
  const result = await target.restore(name, options);
  expect(result.output).toContain(wanted);
  expect(result.output).not.toContain('Type the name');
  expect(result.code).toBe(code);
  expect(await treeOf(it.folder)).toEqual(before);
  expect(await leftOn(world)).toEqual([]);
  for (const url of Object.values(target.data.urls)) {
    const { rows } = await withPool(url, (pool) =>
      pool.query(`SELECT 1 FROM pg_class WHERE relnamespace = 'public'::regnamespace`),
    );
    expect(rows).toEqual([]);
  }
}

/** With the key of the run, so that only its content tells that it is wrong. */
async function sealManifest(it: Case, name: string, manifest: object): Promise<void> {
  const key = new BackupKey(Buffer.from(world.backupKey, 'base64'));
  const path = join(it.folder, 'sets', name, 'manifest.enc');
  await rm(path);
  await seal(path, Readable.from([Buffer.from(JSON.stringify(manifest))]), {
    ...{ key, role: ROLES.manifest(name) },
  });
}

const lacking: [string, (it: Case) => Promise<unknown>, string][] = [
  [
    '(a) its manifest does not name them',
    async (it) => {
      const manifest = await it.manifest(set);
      expect(manifest.version).toBe(2);
      const { analytics, ...databases } = manifest.databases;
      expect(analytics).toBeDefined();
      await sealManifest(it, set, { ...manifest, databases });
    },
    'Refused: the manifest is damaged or was altered.',
  ],
  [
    '(b) their dump is gone',
    (it) => rm(inSet(it, 'analytics.dump.enc')),
    'Refused: the backup is incomplete (analytics.dump.enc).',
  ],
];
test.each(lacking)(
  'stage2-facts-backup AC-03 D-03: a new backup without the statistics is damaged: %s',
  async (_, damage, wanted) => {
    const [checked, restored] = [await good.copy(), await good.copy()];
    for (const it of [checked, restored]) {
      expect(existsSync(inSet(it, 'checked.enc'))).toBe(true);
      await damage(it);
    }
    const { code, output } = await checked.run(['check', '--set', set]);
    expect(output).toContain(`${wanted} Set ${set}`);
    expect(code).toBe(1);
    expect(existsSync(inSet(checked, 'checked.enc'))).toBe(false);
    await expectRefused(restored, `${wanted} Set ${set}`, 1);
  },
);

test('AC-03 invariant 1: (a) a set that failed its check is refused', async () => {
  const it = await world.case();
  const { closed } = world.d;
  await it.data.sql('complaint', 'DELETE FROM complaint_media WHERE complaint_id = $1', [closed]);
  expect((await it.run('create')).code).toBe(0);
  expect((await it.run('check')).code).toBe(1);
  const [name = ''] = await it.sets();
  const wanted = `Refused: this backup never passed the check. Run: pnpm backup:check --set ${name}`;
  await expectRefused(it, wanted, 2);
});

type Damage = [string, (it: Case) => Promise<unknown>, string, number];
const damages: Damage[] = [
  [
    '(b) one byte of a stored photo is changed',
    async (it) => {
      const { storedName = '' } =
        (await it.manifest(set)).files.find(({ key }) => key.startsWith(world.d.report)) ?? {};
      await flip(join(files(it), storedName));
    },
    'is damaged or was altered',
    1,
  ],
  [
    'a dump is cut',
    (it) => truncate(inSet(it, 'geo.dump.enc'), 5_000),
    'geo.dump.enc is damaged',
    1,
  ],
  [
    'a dump is missing',
    (it) => rm(inSet(it, 'geo.dump.enc')),
    'the backup is incomplete (geo.dump.enc)',
    1,
  ],
  [
    'the manifest is damaged',
    (it) => flip(inSet(it, 'manifest.enc')),
    'the manifest is damaged',
    1,
  ],
  [
    'the record of the check is damaged',
    (it) => flip(inSet(it, 'checked.enc')),
    'never passed the check',
    2,
  ],
];
test.each(damages)(
  'AC-03 NFR-07: refused, and no file of the backup changes, when %s',
  async (_, damage, wanted, code) => {
    const it = await good.copy();
    await damage(it);
    const hadRecord = existsSync(inSet(it, 'checked.enc'));
    await expectRefused(it, wanted, code);
    expect(hadRecord).toBe(true);
    expect(existsSync(inSet(it, 'checked.enc'))).toBe(true);
  },
);

test('AC-03: an unfinished set, a set that is not there and a wrong name are refused', async () => {
  const it = await good.copy();
  await rename(join(it.folder, 'sets', set), join(it.folder, 'sets', `${set}.partial`));
  await expectRefused(it, `the backup is incomplete (${set}.partial)`, 1, {
    input: `${set}.partial\n`,
  });
  await expectRefused(it, `There is no backup ${set} in the folder`, 2, { input: `${set}\n` });
  await expectRefused(it, '--set must be the name of a backup', 2, { input: '../sets\n' });
});

test('AC-03: (c) another backup key is refused', async () => {
  const env = { BACKUP_KEY: randomBytes(32).toString('base64') };
  await expectRefused(await good.copy(), 'this backup was made with another key', 1, { env });
});

const WRONG =
  'Refused: the 2FA key in .env is not the one of this backup. Set TOTP_ENCRYPTION_KEY and TOTP_KEY_ID to the kept values';
const envFile = (key: string, id: string) => `TOTP_ENCRYPTION_KEY=${key}\nTOTP_KEY_ID=${id}\n`;
test('AC-03 D-12: (d) another 2FA key, another ID or another key in the terminal is refused', async () => {
  await expectRefused(good, WRONG, 2, { envFile: envFile(otherKey, '1') });
  await expectRefused(good, WRONG, 2, { envFile: envFile(world.totpKey, '2') });
  const inTerminal = (name: string) =>
    `Refused: ${name} in this terminal differs from .env. Run: unset ${name}`;
  for (const [name, value] of [
    ['TOTP_ENCRYPTION_KEY', otherKey],
    ['TOTP_KEY_ID', '2'],
  ] as const) {
    await expectRefused(good, inTerminal(name), 2, { env: { [name]: value } });
  }
});

test('AC-03 P-1: (e) with --lost-2fa-key the restore ends with 0 and keeps the secrets as they were', async () => {
  const target = await world.target(good);
  const options = { envFile: envFile(otherKey, '1') };
  const { code, output } = await target.restore(set, options, '--lost-2fa-key');
  expect(output).not.toContain('2FA key');
  expect(code, output).toBe(0);
  const secrets = 'SELECT id, totp_secret, totp_key_id FROM staff';
  const kept = (await target.data.sql('identity', secrets)) as {
    id: string;
    totp_secret: string;
  }[];
  expect(kept).toEqual(await good.data.sql('identity', secrets));
  expect(kept).toHaveLength(1);
  const [{ id = '', totp_secret = '' } = {}] = kept;
  expect(() => new TotpCipher(world.totpKey, '1').decrypt(totp_secret, '1', id)).not.toThrow();
  expect(() => new TotpCipher(otherKey, '1').decrypt(totp_secret, '1', id)).toThrow();
});

test('AC-03: (f) a set of newer code is refused with the commit to use', async () => {
  const it = await world.case();
  await it.data.sql(
    'media',
    `INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ('${'f'.repeat(64)}', 9999999999999)`,
  );
  const name = await checkedSet(it);
  const { commit } = (await it.manifest(name)).git ?? {};
  expect(commit).toMatch(/^[0-9a-f]{40}$/);
  await expectRefused(
    it,
    `Refused: this backup was made by newer code (media). Use commit ${commit}`,
    2,
  );
});

test.each(['before the first proof', 'before the last proof'])(
  'AC-03 invariant 1: evidence that is gone %s ends with 1, and nothing can be opened',
  async (moment) => {
    const target = await world.target(good);
    const isFirst = moment.includes('first');
    const { evidence, closed } = world.d;
    const { minio, postgres, ports } = world;
    const gate = isFirst
      ? await StorageGate.open(minio.port, `${evidence}/1/file`, 'PUT')
      : await DatabaseGate.open(postgres.port, 'ANALYZE');
    ports.add(gate.port);
    const env = isFirst
      ? { S3_ENDPOINT: `http://127.0.0.1:${gate.port}` }
      : target.behind(gate.port);
    const running = await target.startRestore(set, { env });
    await gate.gate.arrived(1, 60_000);
    const removed = await withPool(postgres.url('msrp_restore_complaint'), (pool) =>
      pool.query('DELETE FROM complaint_media WHERE complaint_id = $1', [closed]),
    );
    expect(removed.rowCount).toBe(1);
    gate.gate.release();
    const { code, output } = await running.done;
    await gate.close();
    expect(output).toContain(`complaint ${closed} is closed without evidence`);
    expect(output).toContain('The restore is not finished. Run the same command again');
    expect(code).toBe(1);
    await expectClosed(target);
    // Under its temporary name it cannot be used either.
    const left = await leftOn(world);
    expect(left).toContain('msrp_restore_complaint (closed)');
    expect(left.filter((it) => /_restore_/.test(it) && !/closed/.test(it))).toEqual([]);
    const again = await target.restore(set);
    expect(again.code, again.output).toBe(0);
    expect(await leftOn(world)).toEqual([]);
  },
);

test('AC-04 PRV-07: a list that does not load stops the restore before anything is written; nobody is taken as not deleted', async () => {
  const it = await good.copy();
  expect((await it.run('create')).code).toBe(0);
  const newest = (await it.sets()).at(-1) ?? '';
  expect(newest > set).toBe(true);
  // Intact in every way that can be seen from outside, but not a dump.
  const key = new BackupKey(Buffer.from(world.backupKey, 'base64'));
  const folder = join(it.folder, 'sets', newest);
  const manifest = await it.manifest(newest);
  const { identity } = manifest.databases;
  const dump = join(folder, identity.dump);
  const role = ROLES.dump(newest, 'identity');
  await rm(dump);
  const sealed = await seal(dump, Readable.from([Buffer.from('not a dump')]), { key, role });
  const changed = { ...identity, ...sealed };
  await sealManifest(it, newest, {
    ...manifest,
    databases: { ...manifest.databases, identity: changed },
  });

  const target = await world.target(it);
  const { code, output } = await target.restore(set);
  expect(output).toContain(`Deleted accounts are taken from ${newest} and 1 older backup`);
  expect(output).toContain(`identity does not restore: exit code 1. Backup ${newest}`);
  expect(output).not.toContain('The restore is not finished');
  expect(code).toBe(1);
  expect(await leftOn(world)).toEqual([]);
  for (const url of Object.values(target.data.urls)) {
    const { rows } = await withPool(url, (pool) =>
      pool.query(`SELECT 1 FROM pg_class WHERE relnamespace = 'public'::regnamespace`),
    );
    expect(rows).toEqual([]);
  }
});
