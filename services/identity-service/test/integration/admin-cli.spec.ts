import { spawn } from 'node:child_process';
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { AccessRequestPage } from '@msrp/contracts';
import { CITY_A, CITY_B, Harness, newAddress, STAFF_PASSWORD, unitOf } from './harness.ts';

let h: Harness;
beforeAll(async () => (h = await Harness.create()));
afterAll(() => h.close());

function run(command: string, args: string[], input = '') {
  return new Promise<{ code: number | null; output: string }>((resolve, reject) => {
    const child = spawn('node', ['--import', 'tsx', `src/cli/${command}.ts`, '--', ...args], {
      env: { ...process.env, IDENTITY_DATABASE_URL: h.databaseUrl },
    });
    let output = '';
    child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
    child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString()));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, output }));
    child.stdin.end(`${input}\n`);
  });
}
const create = (email: string, password: string, extra: string[] = []) =>
  run('create-admin', ['--email', email, '--name', 'Admin', '--locale', 'uk', ...extra], password);
const staffCount = () => h.rows('SELECT id FROM staff').then((rows) => rows.length);

test('AC-66 AC-67 AC-68 AC-80 AC-81 STF-08 DF-23 DF-31: the server commands', async () => {
  // AC-68: refused passwords. The value is never repeated.
  const short = await create('pl@example.test', 'elevenchars');
  expect(short.code).not.toBe(0);
  const typed = await create('pl@example.test', '', ['--password', STAFF_PASSWORD]);
  expect(typed.code).not.toBe(0);
  expect(typed.output).toContain('Usage');
  const positional = await create('pl@example.test', STAFF_PASSWORD, ['Positional-Pass-1']);
  expect(positional.code).not.toBe(0);
  expect(short.output + typed.output + positional.output).not.toMatch(
    /elevenchars|Quiet-Meadow|Positional/,
  );
  expect(await staffCount()).toBe(0);

  // AC-66
  const email = 'pl@example.test';
  const created = await create(email, STAFF_PASSWORD);
  expect(created.code, created.output).toBe(0);
  expect(created.output).not.toContain(STAFF_PASSWORD);
  const browser = h.browser();
  const login = await browser.post('/staff/auth/login', { email, password: STAFF_PASSWORD }, 200);
  expect(login.body.next).toBe('SETUP');
  const secret = String((await browser.post('/staff/auth/2fa/setup', {}, 200)).body.secret);
  const { body } = await browser.post('/staff/auth/2fa/confirm', { code: h.code(secret) }, 200);
  const [recoveryCode] = body.codes as string[];
  await browser.post('/staff/auth/2fa/recovery-codes/acknowledge', {}, 200);
  for (const city of [CITY_A, CITY_B]) {
    const request = {
      name: 'Petro',
      email: newAddress(),
      cityId: city.city.id,
      role: 'EXECUTOR',
      unitIds: [unitOf(city).id],
      locale: 'uk',
    };
    await h.browser().post('/staff/access-requests', request, 202);
  }
  const page = (await browser.get('/staff/access-requests', 200)).body;
  const { items } = page as unknown as AccessRequestPage;
  expect(items).toHaveLength(2);
  for (const { id } of items) {
    await browser.post(`/staff/access-requests/${id}/decision`, { decision: 'APPROVE' }, 200);
  }

  // AC-67
  const before = await staffCount();
  const again = await create('second@example.test', STAFF_PASSWORD);
  expect(again.code).not.toBe(0);
  expect(again.output).toContain('already exists');
  expect(await staffCount()).toBe(before);

  // AC-81
  const others = [await h.staff('EXECUTOR'), await h.staff('PORTAL_ADMIN')];
  for (const address of [...others.map((person) => person.email), 'nobody@example.test']) {
    const refused = await run('reset-admin-2fa', ['--email', address]);
    expect(refused.code).not.toBe(0);
    expect(refused.output).toContain('no platform admin');
  }
  for (const person of others) await h.signedIn(person);

  // AC-80
  const audit = () => h.rows('SELECT * FROM staff_audit_log ORDER BY id');
  const entries = (await audit()).length;
  const reset = await run('reset-admin-2fa', ['--email', email]);
  expect(reset.code, reset.output).toBe(0);
  await browser.get('/staff/me', 401);
  const next = h.browser();
  const second = await next.post('/staff/auth/login', { email, password: STAFF_PASSWORD }, 200);
  expect(second.body.next).toBe('SETUP');
  await next.post('/staff/auth/2fa', { recoveryCode }, 400);
  const fresh = String((await next.post('/staff/auth/2fa/setup', {}, 200)).body.secret);
  expect(fresh).not.toBe(secret);
  const rows = await audit();
  expect(rows).toHaveLength(entries + 1);
  const row = rows.find(({ actor_id }) => actor_id === null);
  expect(row).toMatchObject({ action: 'RESET_2FA' });
  expect(JSON.stringify(row)).not.toContain('@');
}, 60_000);
