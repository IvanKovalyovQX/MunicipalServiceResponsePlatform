import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, newAddress, PASSWORD } from './harness.ts';

let h: Harness;
beforeAll(async () => (h = await Harness.create()));
afterAll(() => h.close());

const register = (email: string, password = PASSWORD, locale = 'uk', returnTo?: string) =>
  h.browser().post('/auth/register', { email, password, locale, returnTo });

test('AC-01 AUTH-01: registration creates no session and one confirmation email', async () => {
  const browser = h.browser();
  const email = newAddress();
  const before = await h.countEmails();
  await browser.post('/auth/register', { email, password: PASSWORD, locale: 'uk' }, 202);
  expect(browser.cookies.size).toBe(0);
  expect(await h.countEmails()).toBe(before + 1);
  expect((await h.lastNotice())?.notice).toMatchObject({
    template: 'email-confirmation',
    recipient: email,
    locale: 'uk',
    linkValidHours: 24,
  });
});

test('AC-03 AC-06 AUTH-02: opening changes nothing, the password confirms', async () => {
  const email = newAddress();
  await register(email);
  const token = await h.linkToken();
  const browser = h.browser();
  await browser.post('/auth/login', { email, password: PASSWORD }, 401);
  await browser.post('/auth/email/confirm', { token, password: PASSWORD }, 200);
  expect(browser.cookies.size).toBe(0);
  await browser.post('/auth/login', { email, password: PASSWORD }, 200);
  expect((await browser.get('/me', 200)).body.emailConfirmed).toBe(true);
});

test('AC-06 AUTH-02: an unconfirmed account answers like a wrong password', async () => {
  const unconfirmed = newAddress();
  const password = 'Unconfirmed-Harbor-1';
  await register(unconfirmed, password);
  const token = await h.linkToken();
  const answers = async (email: string) => {
    const browser = h.browser();
    const seen: unknown[] = [];
    for (let i = 0; i < 6; i++) {
      const { status, body } = await browser.post('/auth/login', { email, password });
      seen.push([status, { ...body, correlationId: '' }]);
    }
    expect(browser.cookies.size).toBe(0);
    return seen;
  };
  const refused = await answers(unconfirmed);
  expect(refused.map((answer) => (answer as [number])[0])).toEqual([401, 401, 401, 401, 401, 429]);
  expect(refused[0]).toMatchObject([401, { code: 'INVALID_CREDENTIALS' }]);
  expect(await answers(await h.resident())).toEqual(refused);
  expect(
    await h.rows(`SELECT 1 FROM session s JOIN citizen c ON c.id = s.account_id
    WHERE c.email = '${unconfirmed}'`),
  ).toEqual([]);
  // The password was right all along: only the confirmation was missing.
  h.advance(15 * 60_000);
  await h.browser().post('/auth/email/confirm', { token, password }, 200);
  await h.browser().post('/auth/login', { email: unconfirmed, password }, 200);
});

test('AUTH-02: a session from before the rule ends when the address is unconfirmed', async () => {
  const email = await h.resident();
  const browser = h.browser();
  await browser.post('/auth/login', { email, password: PASSWORD }, 200);
  await browser.get('/me', 200);
  await h.rows(`UPDATE citizen SET email_verified_at = NULL WHERE email = '${email}'`);
  await browser.get('/me', 401);
});

test('AC-07 AUTH-03: registering a confirmed address again changes nothing', async () => {
  const email = await h.resident();
  const known = await register(` ${email.toUpperCase()} `, 'Other-Password-2026');
  const unknown = await register(newAddress());
  expect([known.status, known.body]).toEqual([unknown.status, unknown.body]);
  const [sent] = await h.rows<{ kind: string }>(
    `SELECT kind FROM email_request r JOIN citizen c ON c.id = r.account_id
     WHERE c.email = '${email}' ORDER BY r.id DESC LIMIT 1`,
  );
  expect(sent?.kind).toBe('account-exists');
  await h.browser().post('/auth/login', { email, password: PASSWORD }, 200);
  await h.browser().post('/auth/login', { email, password: 'Other-Password-2026' }, 401);
});

test('AC-08 AUTH-02: the newest registration of an unconfirmed address wins', async () => {
  const email = newAddress();
  await register(email);
  const first = await h.linkToken();
  const next = 'Second-Harbor-2026';
  await register(email, next);
  const second = await h.linkToken();
  const confirm = async (token: string, password: string) =>
    (await h.browser().post('/auth/email/confirm', { token, password })).body.code;
  for (const password of [PASSWORD, next]) {
    expect(await confirm(first, password)).toBe('TOKEN_INVALID');
  }
  expect(await confirm(second, PASSWORD)).toBe('INVALID_CREDENTIALS');
  expect(await confirm(second, next)).toBeUndefined();
  await h.browser().post('/auth/login', { email, password: PASSWORD }, 401);
  await h.browser().post('/auth/login', { email, password: next }, 200);
});

test('AUTH-01: parallel registrations of one address create one account', async () => {
  const email = newAddress();
  const replies = await Promise.all([1, 2, 3].map(() => register(email)));
  expect(replies.map(({ status }) => status)).toEqual([202, 202, 202]);
  expect(await h.rows(`SELECT id FROM citizen WHERE email = '${email}'`)).toHaveLength(1);
});

test('AC-05 AUTH-02: a new link replaces the old one and keeps the return path', async () => {
  const email = newAddress();
  await register(email, PASSWORD, 'uk', '/cities/1/districts/2');
  const first = await h.linkToken();
  await h.browser().post('/auth/email/resend', { email }, 202);
  const second = await h.linkToken();
  expect(second).not.toBe(first);
  await h.browser().post('/auth/email/confirm', { token: first, password: PASSWORD }, 400);
  const done = await h.browser().post('/auth/email/confirm', { token: second, password: PASSWORD });
  expect(done).toMatchObject({ status: 200, body: { returnTo: '/cities/1/districts/2' } });
});

test('AC-04 AUTH-02: a link works before 24 hours, once', async () => {
  const [early, late] = [newAddress(), newAddress()];
  await register(early);
  const earlyToken = await h.linkToken();
  await register(late);
  const lateToken = await h.linkToken();
  h.advance(24 * 3_600_000 - 60_000);
  const confirm = (token: string) =>
    h.browser().post('/auth/email/confirm', { token, password: PASSWORD });
  expect((await confirm(earlyToken)).status).toBe(200);
  expect((await confirm(earlyToken)).body.code).toBe('TOKEN_INVALID');
  h.advance(60_000);
  expect((await confirm(lateToken)).body.code).toBe('TOKEN_INVALID');
});

test('AC-02 AUTH-01: a refused password names the reason and sends nothing', async () => {
  const before = await h.countEmails();
  const { status, body } = await register(newAddress(), 'passwordpassword');
  expect([status, body.code]).toEqual([422, 'PASSWORD_REJECTED']);
  expect(body.errors).toEqual([{ field: 'password', reason: 'COMMON_PASSWORD' }]);
  expect(await h.countEmails()).toBe(before);
});

test('AC-10 AC-11 AUTH-01: a session ends after 30 days and at sign-out', async () => {
  const email = await h.resident();
  const browser = h.browser();
  await browser.post('/auth/login', { email, password: PASSWORD }, 200);
  const copy = h.browser();
  for (const [key, value] of browser.cookies) copy.cookies.set(key, value);
  h.advance(30 * 24 * 3_600_000 - 60_000);
  await browser.get('/me', 200);
  h.advance(60_000);
  await browser.get('/me', 401);

  await browser.post('/auth/login', { email, password: PASSWORD }, 200);
  for (const [key, value] of browser.cookies) copy.cookies.set(key, value);
  await copy.get('/me', 200);
  await browser.post('/auth/logout', {}, 204);
  await copy.get('/me', 401);
});
