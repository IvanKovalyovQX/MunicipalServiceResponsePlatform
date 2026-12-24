import { afterAll, beforeAll, expect, test } from 'vitest';
import type { StaffAccountPage } from '@msrp/contracts';
import {
  CITY_A,
  CITY_B,
  Harness,
  newAddress,
  STAFF_PASSWORD,
  unitOf,
  type Browser,
  type TestStaff,
} from './harness.ts';

let h: Harness;
let portalAdmin: TestStaff;
let admin: Browser;
beforeAll(async () => {
  h = await Harness.create();
  portalAdmin = await h.staff('PORTAL_ADMIN');
});
afterAll(() => h.close());

/** A new session each time: the clock moves a lot, and staff sessions end when idle. */
const signInAdmin = async () => (admin = await h.signedIn(portalAdmin));
const act = (browser: Browser, { id }: { id: string }, action: string) =>
  browser.post(`/staff/accounts/${id}/${action}`);
const setRole = (browser: Browser, { id }: { id: string }, body: object) =>
  browser.call('PUT', `/staff/accounts/${id}/role`, body);

async function passwordStep({ email }: TestStaff): Promise<Browser> {
  h.advance(30_000);
  const browser = h.browser();
  await browser.post('/staff/auth/login', { email, password: STAFF_PASSWORD }, 200);
  return browser;
}

test('AC-54 AC-55 AC-56 STF-06: blocking ends everything, unblocking allows sign-in', async () => {
  const person = await h.staff('EXECUTOR');
  const { email } = person;
  const sessions = [await h.signedIn(person), await h.signedIn(person)];
  await h.browser().post('/staff/auth/password/forgot', { email }, 202);
  const token = await h.linkToken();
  const step = await passwordStep(person);
  await signInAdmin();
  expect((await act(admin, person, 'block')).status).toBe(200);

  for (const session of sessions) await session.get('/staff/me', 401);
  const login = await h.browser().post('/staff/auth/login', { email, password: STAFF_PASSWORD });
  expect([login.status, login.body.code]).toEqual([401, 'INVALID_CREDENTIALS']);
  const before = await h.countEmails();
  await h.browser().post('/staff/auth/password/forgot', { email }, 202);
  expect(await h.countEmails()).toBe(before);
  const reset = { token, password: 'New-Harbor-2026!' };
  await h.browser().post('/staff/auth/password/reset', reset, 400);
  await step.post('/staff/auth/2fa', { code: h.code(person.secret) }, 400);
  expect((await act(admin, person, 'block')).status).toBe(409);

  expect((await act(admin, person, 'unblock')).status).toBe(200);
  for (const session of sessions) await session.get('/staff/me', 401);
  await h.browser().post('/staff/auth/password/reset', reset, 400);
  await h.signedIn(person);
});

/** Sets up 2FA for a person who has none and returns the new key and recovery codes. */
async function setUp({ email }: TestStaff) {
  const browser = h.browser();
  const login = await browser.post('/staff/auth/login', { email, password: STAFF_PASSWORD }, 200);
  expect(login.body.next).toBe('SETUP');
  const setup = await browser.post('/staff/auth/2fa/setup', {}, 200);
  const secret = setup.body.secret as string;
  const confirmed = await browser.post('/staff/auth/2fa/confirm', { code: h.code(secret) }, 200);
  await browser.post('/staff/auth/2fa/recovery-codes/acknowledge', {}, 200);
  h.advance(30_000);
  return { secret, codes: confirmed.body.codes as string[] };
}

test('AC-57 AC-85 DF-22: a 2FA reset ends sessions, the open code step and the old codes', async () => {
  const person = await h.staff('EXECUTOR', undefined, { enrolled: false });
  const old = await setUp(person);
  const session = await h.signedIn({ ...person, secret: old.secret });
  const step = await passwordStep(person);
  await signInAdmin();
  expect((await act(admin, person, '2fa-reset')).body.twoFactorEnabled).toBe(false);
  await session.get('/staff/me', 401);
  await step.post('/staff/auth/2fa', { code: h.code(old.secret) }, 400);

  // Also after the new setup only the new key and the new codes work.
  const { secret } = await setUp(person);
  const next = await passwordStep(person);
  await next.post('/staff/auth/2fa', { code: h.code(old.secret) }, 401);
  await next.post('/staff/auth/2fa', { recoveryCode: old.codes[0] }, 401);
  await next.post('/staff/auth/2fa', { code: h.code(secret) }, 200);
});

test('AC-85 STF-04: a password reset by email ends the open code step', async () => {
  const person = await h.staff('EXECUTOR');
  const step = await passwordStep(person);
  await h.browser().post('/staff/auth/password/forgot', { email: person.email }, 202);
  const body = { token: await h.linkToken(), password: 'New-Harbor-2026!' };
  await h.browser().post('/staff/auth/password/reset', body, 204);
  await step.post('/staff/auth/2fa', { code: h.code(person.secret) }, 400);
});

test('AC-58 ROLE-01: a new role applies to the next request', async () => {
  const person = await h.staff('EXECUTOR');
  const session = await h.signedIn(person);
  await signInAdmin();
  expect((await setRole(admin, person, { role: 'CONTROLLER' })).status).toBe(200);
  const { body } = await session.get('/staff/me', 200);
  expect(body).toMatchObject({ role: 'CONTROLLER', city: CITY_A.city, units: [] });
});

test('AC-59 AC-60 ROLE-02: nobody acts outside their scope or on themselves', async () => {
  const platform = await h.staff('PLATFORM_ADMIN');
  const controller = await h.staff('CONTROLLER');
  const foreign = [await h.staff('EXECUTOR', CITY_B), await h.staff('PORTAL_ADMIN'), platform];
  await signInAdmin();
  const platformBrowser = await h.signedIn(platform);
  const count = () => h.rows('SELECT count(*) AS n FROM staff_audit_log');
  const before = await count();
  const targets: [Browser, TestStaff][] = [
    ...foreign.map((person): [Browser, TestStaff] => [admin, person]),
    [admin, portalAdmin],
    [platformBrowser, platform],
  ];
  for (const [browser, person] of targets) {
    for (const action of ['block', 'unblock', '2fa-reset']) {
      expect((await act(browser, person, action)).status, `${person.email} ${action}`).toBe(403);
    }
    expect((await setRole(browser, person, { role: 'CONTROLLER' })).status).toBe(403);
  }
  expect((await setRole(admin, controller, { role: 'PORTAL_ADMIN' })).status).toBe(403);
  const move = { role: 'EXECUTOR', cityId: CITY_B.city.id, unitIds: [unitOf(CITY_B).id] };
  expect((await setRole(admin, controller, move)).status).toBe(403);
  expect(await count()).toEqual(before);

  const { body } = await admin.get('/staff/accounts?limit=100', 200);
  for (const { role, city } of (body as unknown as StaffAccountPage).items) {
    expect(['EXECUTOR', 'CONTROLLER']).toContain(role);
    expect(city?.id).toBe(CITY_A.city.id);
  }
});

test('AC-84 STF-06: one audit entry for each action, without personal data', async () => {
  const person = await h.staff('CONTROLLER');
  await signInAdmin();
  const actor = `actor_id = '${portalAdmin.id}'`;
  const known = await h.rows<{ id: string }>(`SELECT id FROM staff_audit_log WHERE ${actor}`);
  const emails = [newAddress(), newAddress()];
  for (const email of emails) {
    const body = { name: 'Petro', email, cityId: CITY_A.city.id, role: 'CONTROLLER', locale: 'uk' };
    await h.browser().post('/staff/access-requests', body, 202);
  }
  const [approved, rejected] = [
    await h.pendingRequest(admin, emails[0] ?? ''),
    await h.pendingRequest(admin, emails[1] ?? ''),
  ];
  const decision = (id: string) => `/staff/access-requests/${id}/decision`;
  await admin.post(decision(approved.id), { decision: 'APPROVE' }, 200);
  await admin.post(decision(rejected.id), { decision: 'REJECT', reason: 'Secret reason' }, 200);
  await act(admin, person, 'block');
  await act(admin, person, 'unblock');
  await setRole(admin, person, { role: 'EXECUTOR', unitIds: [unitOf(CITY_A).id] });
  await act(admin, person, '2fa-reset');
  await act(admin, portalAdmin, 'block');

  const rows = (await h.rows(`SELECT * FROM staff_audit_log WHERE ${actor} ORDER BY id`)).filter(
    ({ id }) => !known.some((row) => row.id === id),
  );
  expect(rows.map(({ action, subject_id }) => [action, subject_id])).toEqual([
    ['APPROVE', approved.id],
    ['REJECT', rejected.id],
    ['BLOCK', person.id],
    ['UNBLOCK', person.id],
    ['CHANGE_ROLE', person.id],
    ['RESET_2FA', person.id],
  ]);
  expect(rows[4]).toMatchObject({ old: { role: 'CONTROLLER' }, new: { role: 'EXECUTOR' } });
  expect(JSON.stringify(rows)).not.toMatch(/@|Petro|Secret reason/);
  for (const statement of [
    'UPDATE staff_audit_log SET actor_id = NULL',
    'DELETE FROM staff_audit_log',
  ]) {
    await expect(h.rows(statement)).rejects.toMatchObject({
      cause: { message: 'staff_audit_log is append-only' },
    });
  }
});
