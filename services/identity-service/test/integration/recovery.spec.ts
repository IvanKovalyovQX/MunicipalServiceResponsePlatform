import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, MINUTE, newAddress, PASSWORD, STAFF_PASSWORD } from './harness.ts';

let h: Harness;
beforeAll(async () => (h = await Harness.create()));
afterAll(() => h.close());

const NEW = 'New-Harbor-2026!';
const forgot = (email: string) => h.browser().post('/auth/password/forgot', { email });
const reset = (token: string, password = NEW) =>
  h.browser().post('/auth/password/reset', { token, password });
const signIn = async (email: string, password: string) =>
  (await h.browser().post('/auth/login', { email, password })).status;

test('AC-12 AC-13 AUTH-03: recovery is neutral and ends every session', async () => {
  const email = await h.resident();
  const browsers = [h.browser(), h.browser()];
  for (const browser of browsers)
    await browser.post('/auth/login', { email, password: PASSWORD }, 200);
  const unknown = await forgot(newAddress());
  const before = await h.countEmails();
  const known = await forgot(email);
  expect([known.status, known.body]).toEqual([unknown.status, unknown.body]);
  expect(await h.countEmails()).toBe(before + 1);

  const done = await reset(await h.linkToken());
  expect(done.status).toBe(204);
  expect(done.headers.getSetCookie()).toEqual([]);
  for (const browser of browsers) await browser.get('/me', 401);
  expect(await signIn(email, PASSWORD)).toBe(401);
  expect(await signIn(email, NEW)).toBe(200);
});

test('AC-14 AUTH-03: used, replaced and expired links do not work', async () => {
  const email = await h.resident();
  await forgot(email);
  const replaced = await h.linkToken();
  await forgot(email);
  const used = await h.linkToken();
  h.advance(59 * MINUTE);
  expect((await reset(replaced)).body.code).toBe('TOKEN_INVALID');
  expect((await reset(used)).status).toBe(204);
  expect((await reset(used, 'Third-Harbor-2026')).body.code).toBe('TOKEN_INVALID');
  await forgot(email);
  const expired = await h.linkToken();
  h.advance(60 * MINUTE);
  expect((await reset(expired, 'Third-Harbor-2026')).body.code).toBe('TOKEN_INVALID');
  expect(await signIn(email, NEW)).toBe(200);
});

test('DF-06: of two parallel uses of one link only one succeeds', async () => {
  const email = await h.resident();
  await forgot(email);
  const token = await h.linkToken();
  const replies = await Promise.all([reset(token), reset(token, 'Other-Harbor-2026')]);
  expect(replies.map(({ status }) => status).sort()).toEqual([204, 400]);
});

test('AC-15 AUTH-03: a refused password does not use up the link', async () => {
  await forgot(await h.resident());
  const token = await h.linkToken();
  const { status, body } = await reset(token, 'short-pass1');
  expect([status, body.errors]).toEqual([422, [{ field: 'password', reason: 'TOO_SHORT' }]]);
  expect((await reset(token, 'lamp river ox')).status).toBe(204);
});

test('AC-16 AUTH-03: recovery confirms an unconfirmed address', async () => {
  const email = newAddress();
  await h.browser().post('/auth/register', { email, password: PASSWORD, locale: 'uk' }, 202);
  await forgot(email);
  expect((await reset(await h.linkToken())).status).toBe(204);
  const browser = h.browser();
  await browser.post('/auth/login', { email, password: NEW }, 200);
  expect((await browser.get('/me', 200)).body.emailConfirmed).toBe(true);
});

test('AC-86 DF-32: recovery replaces a password chosen by someone else', async () => {
  const email = newAddress();
  await h.browser().post('/auth/register', { email, password: 'Attacker-Pass-2026', locale: 'uk' });
  await forgot(email);
  await reset(await h.linkToken());
  expect(await signIn(email, 'Attacker-Pass-2026')).toBe(401);
});

test('DF-06: a link of one kind or side does not work for another', async () => {
  const email = await h.resident();
  await forgot(email);
  const token = await h.linkToken();
  const browser = h.browser();
  await browser.post('/auth/email/confirm', { token, password: PASSWORD }, 400);
  await browser.post('/staff/auth/password/reset', { token, password: NEW }, 400);
});

test('AC-53 STF-04: staff recovery ends the session and keeps 2FA', async () => {
  const person = await h.staff('EXECUTOR');
  const browser = await h.signedIn(person);
  const { email } = person;
  await h.browser().post('/staff/auth/password/forgot', { email }, 202);
  const token = await h.linkToken();
  for (let minutes = 0; minutes < 59; minutes += 20) {
    // Kept active, so that the idle limit cannot be the reason for the 401 below.
    await browser.get('/staff/me', 200);
    h.advance(Math.min(20, 59 - minutes) * MINUTE);
  }
  await browser.get('/staff/me', 200);
  await h.browser().post('/staff/auth/password/reset', { token, password: NEW }, 204);
  await browser.get('/staff/me', 401);
  await h.browser().post('/staff/auth/login', { email, password: STAFF_PASSWORD }, 401);
  const next = await h.browser().post('/staff/auth/login', { email, password: NEW }, 200);
  expect(next.body.next).toBe('VERIFY');
});

test('AC-42 STF-04: staff without a password get a 72-hour link by recovery', async () => {
  const { email } = await h.staff('EXECUTOR', undefined, { enrolled: false, password: null });
  await h.browser().post('/staff/auth/password/forgot', { email }, 202);
  const last = await h.lastNotice();
  expect(last?.notice).toMatchObject({ template: 'staff-password-reset', linkValidHours: 72 });
  h.advance(72 * 60 * MINUTE - MINUTE);
  const body = { token: last?.token, password: NEW };
  await h.browser().post('/staff/auth/password/reset', body, 204);
  const next = await h.browser().post('/staff/auth/login', { email, password: NEW }, 200);
  expect(next.body.next).toBe('SETUP');
});
