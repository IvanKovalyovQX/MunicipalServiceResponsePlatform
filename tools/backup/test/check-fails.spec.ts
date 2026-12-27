import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { allPassBut, verdicts } from './support/lines.ts';
import { checkContainers, World } from './support/world.ts';

let world: World;
beforeAll(async () => {
  world = await World.create();
});
afterAll(() => world?.close());

test('AC-03 invariant 1: a closed complaint without its evidence row fails Evidence only', async () => {
  const it = await world.case();
  const { closed } = world.d;
  await it.data.sql('complaint', 'DELETE FROM complaint_media WHERE complaint_id = $1', [closed]);
  expect((await it.run('create')).code).toBe(0);
  const { code, output } = await it.run('check');
  expect(verdicts(output)).toEqual(allPassBut({ Evidence: 'FAIL' }));
  expect(output).toContain(`complaint ${closed} is closed without evidence`);
  expect(code).toBe(1);
  expect(await checkContainers(await it.folderId())).toEqual([]);
  const [set = ''] = await it.sets();
  expect(existsSync(join(it.folder, 'sets', set, 'checked.enc'))).toBe(false);
});

test('AC-03 invariant 1: evidence that is not attached in media fails Evidence only', async () => {
  const it = await world.case();
  await it.data.sql(
    'media',
    `UPDATE media SET complaint_id = NULL, purpose = NULL, resolution_no = NULL, expires_at = now()
     WHERE id = $1`,
    [world.d.evidence],
  );
  expect((await it.run('create')).code).toBe(0);
  const { code, output } = await it.run('check');
  expect(verdicts(output)).toEqual(allPassBut({ Evidence: 'FAIL' }));
  expect(code).toBe(1);
});

test.each([
  ['complaint', 'complaint_log', 'complaint_log_append_only'],
  ['catalog', 'catalog_audit_log', 'catalog_audit_log_append_only'],
] as const)(
  'AC-03 invariant 7: a switched off trigger in %s fails Append-only only',
  async (database, table, trigger) => {
    const it = await world.case();
    await it.data.sql(database, `ALTER TABLE ${table} DISABLE TRIGGER ${trigger}`);
    expect((await it.run('create')).code).toBe(0);
    const { code, output } = await it.run('check');
    expect(verdicts(output)).toEqual(allPassBut({ 'Append-only': 'FAIL' }));
    expect(output).toContain(`${database}: ${trigger} is missing or switched off`);
    expect(code).toBe(1);
  },
);

test('AC-03 D-6: another 2FA key under the same ID fails 2FA key only and removes the earlier record', async () => {
  const it = await world.case();
  expect((await it.run('create')).code).toBe(0);
  expect((await it.run('check')).code).toBe(0);
  const [set = ''] = await it.sets();
  const record = join(it.folder, 'sets', set, 'checked.enc');
  expect(existsSync(record)).toBe(true);

  const TOTP_ENCRYPTION_KEY = randomBytes(32).toString('base64url');
  const { code, output } = await it.run('check', { env: { TOTP_ENCRYPTION_KEY } });
  expect(verdicts(output)).toEqual(allPassBut({ '2FA key': 'FAIL' }));
  expect(output).toContain('1 of 1 secrets do not open');
  expect(code).toBe(1);
  expect(existsSync(record)).toBe(false);
  for (const value of [TOTP_ENCRYPTION_KEY, world.totpKey, 'JBSWY3DPEHPK3PXP']) {
    expect(output).not.toContain(value);
  }
});

test('AC-03 4.5: data that does not fit into the memory fails Databases and removes the earlier record', async () => {
  const it = await world.case();
  // About 190 MB that cannot be compressed, more than the pipe and the small check can hold.
  await it.data.sql(
    'complaint',
    `INSERT INTO complaint_log (complaint_id, actor_type, action, to_status, payload, created_at)
     SELECT $1, 'SYSTEM', 'overdue', 'OPEN', jsonb_build_object('x', text), now()
     FROM generate_series(1, 3000) n
       CROSS JOIN LATERAL (SELECT string_agg(md5(random()::text || n || m), '') AS text
                           FROM generate_series(1, 2000) m) t`,
    [world.d.open],
  );
  expect((await it.run('create')).code).toBe(0);
  expect((await it.run('check')).code).toBe(0);
  const [set = ''] = await it.sets();
  const record = join(it.folder, 'sets', set, 'checked.enc');
  expect(existsSync(record)).toBe(true);

  const { code, output } = await it.run('check', { env: { BACKUP_CHECK_MEMORY_MB: '512' } });
  expect(output).toContain('FAIL Databases: complaint does not restore');
  expect(output).toContain('raise BACKUP_CHECK_MEMORY_MB');
  expect(code).toBe(1);
  expect(existsSync(record)).toBe(false);
  expect(await checkContainers(await it.folderId())).toEqual([]);
});
