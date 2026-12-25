import { afterAll, beforeAll, expect, test } from 'vitest';
import { CITY_A, Harness, newAddress, PASSWORD, STAFF_PASSWORD, type Browser } from './harness.ts';

let h: Harness;
let short: Harness;
/** The real limit per client address, which `h` raises. */
let strict: Harness;
beforeAll(async () => {
  [h, short, strict] = await Promise.all([
    Harness.create(),
    Harness.create({
      limits: { loginWindowSeconds: 2, publicIpMax: 30, publicIpWindowSeconds: 2 },
    }),
    Harness.create({ limits: { publicIpMax: 30 } }),
  ]);
});
afterAll(() => Promise.all([h.close(), short.close(), strict.close()]));

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const WRONG = 'wrong-password-1';
const register = (browser: Browser, email = newAddress()) =>
  browser.post('/auth/register', { email, password: PASSWORD, locale: 'uk' });
const requestAccess = (browser: Browser, email = newAddress()) =>
  browser.post('/staff/access-requests', {
    name: 'Petro Koval',
    email,
    cityId: CITY_A.city.id,
    role: 'CONTROLLER',
    locale: 'uk',
  });

test('AC-69 AUTH-01: the sixth attempt is refused, even with the right password', async () => {
  const email = await h.resident();
  const browser = h.browser();
  const attempt = (password: string) => browser.post('/auth/login', { email, password });
  for (let i = 0; i < 5; i++) expect((await attempt(WRONG)).status).toBe(401);
  const refused = await attempt(PASSWORD);
  expect([refused.status, refused.body.code]).toEqual([429, 'RATE_LIMITED']);
  const retryAfter = Number(refused.headers.get('retry-after'));
  expect(retryAfter).toBeGreaterThan(890);
  expect(retryAfter).toBeLessThanOrEqual(900);
  // Another person at another address is not affected.
  await h.browser().post('/auth/login', { email, password: PASSWORD }, 200);
});

test('AC-69 AUTH-01: the right password works after Retry-After', async () => {
  const email = await short.resident();
  const browser = short.browser();
  for (let i = 0; i < 5; i++) await browser.post('/auth/login', { email, password: WRONG }, 401);
  const refused = await browser.post('/auth/login', { email, password: PASSWORD }, 429);
  await wait(Number(refused.headers.get('retry-after')) * 1000 + 100);
  await browser.post('/auth/login', { email, password: PASSWORD }, 200);
});

test('AC-69 AUTH-01: parallel guesses cannot pass the limit together', async () => {
  const email = await h.resident();
  const browser = h.browser();
  const replies = await Promise.all(
    Array.from({ length: 12 }, () => browser.post('/auth/login', { email, password: WRONG })),
  );
  expect(replies.filter(({ status }) => status === 401)).toHaveLength(5);
  expect(replies.filter(({ status }) => status === 429)).toHaveLength(7);
});

test('AC-70 AUTH-01: a success clears the failures of the account', async () => {
  const email = await h.resident();
  const browser = h.browser();
  for (let round = 0; round < 2; round++) {
    for (let i = 0; i < 4; i++) await browser.post('/auth/login', { email, password: WRONG }, 401);
    await browser.post('/auth/login', { email, password: PASSWORD }, 200);
  }
});

test('AC-71 AUTH-03: an unknown address is limited in the same way', async () => {
  const browser = h.browser();
  const attempt = () =>
    browser.post('/auth/login', { email: 'ghost@example.test', password: WRONG });
  for (let i = 0; i < 5; i++) expect((await attempt()).body.code).toBe('INVALID_CREDENTIALS');
  expect((await attempt()).status).toBe(429);
});

test('AC-72 AUTH-01: 20 failures from one client address stop all its sign-ins', async () => {
  const email = await h.resident();
  const browser = h.browser();
  for (let account = 0; account < 5; account++) {
    const unknown = newAddress();
    for (let i = 0; i < 4; i++) {
      await browser.post('/auth/login', { email: unknown, password: WRONG }, 401);
    }
  }
  await browser.post('/auth/login', { email, password: PASSWORD }, 429);
  await h.browser().post('/auth/login', { email, password: PASSWORD }, 200);
});

test('AC-72 AUTH-01: successful sign-ins do not use up the limit of an address', async () => {
  const email = await h.resident();
  const browser = h.browser();
  for (let i = 0; i < 25; i++)
    await browser.post('/auth/login', { email, password: PASSWORD }, 200);
});

test('STF-04: the right staff password alone does not clear earlier failures', async () => {
  const { email } = await h.staff('EXECUTOR');
  const browser = h.browser();
  const attempt = (password: string) => browser.post('/staff/auth/login', { email, password });
  for (let i = 0; i < 4; i++) expect((await attempt(WRONG)).status).toBe(401);
  expect((await attempt(STAFF_PASSWORD)).status).toBe(200);
  expect((await attempt(WRONG)).status).toBe(401);
  expect((await attempt(WRONG)).status).toBe(429);
});

test('AC-73 DF-24: each kind of request has its own limit of three', async () => {
  const [registered, unknown, third] = [newAddress(), newAddress(), newAddress()];
  expect((await register(h.browser(), registered)).status).toBe(202);
  for (const email of [registered, unknown]) {
    const forgot = () => h.browser().post('/auth/password/forgot', { email });
    for (let i = 0; i < 3; i++) expect((await forgot()).status).toBe(202);
    const refused = await forgot();
    expect(refused.status).toBe(429);
    expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(3_590);
  }
  expect((await register(h.browser(), third)).status).toBe(202);
  const resend = () => h.browser().post('/auth/email/resend', { email: third });
  expect([(await resend()).status, (await resend()).status]).toEqual([202, 202]);
  expect((await resend()).status).toBe(429);
  await h.browser().post('/auth/password/forgot', { email: third }, 202);
  await h.browser().post('/staff/auth/password/forgot', { email: third }, 202);
});

test('AC-73 DF-24: staff recovery and access requests are limited independently', async () => {
  const email = newAddress();
  const recover = () => h.browser().post('/staff/auth/password/forgot', { email });
  for (const send of [recover, () => requestAccess(h.browser(), email)]) {
    for (let i = 0; i < 3; i++) expect((await send()).status).toBe(202);
    const refused = await send();
    expect([refused.status, refused.body.code]).toEqual([429, 'RATE_LIMITED']);
    expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(3_590);
  }
});

test('AC-82 DF-24: the 31st request within an hour is refused and leaves nothing behind', async () => {
  const browser = strict.browser();
  const post = (path: string) => () => browser.post(path, { email: newAddress() });
  const kinds = [
    () => register(browser),
    () => requestAccess(browser),
    post('/auth/email/resend'),
    post('/auth/password/forgot'),
    post('/staff/auth/password/forgot'),
  ];
  const accepted = await Promise.all(
    Array.from({ length: 6 }, () => kinds.map((send) => send())).flat(),
  );
  expect(accepted.map(({ status }) => status)).toEqual(Array.from({ length: 30 }, () => 202));

  const stored = async () =>
    Promise.all(
      ['citizen', 'access_request', 'email_request', 'outbox'].map(
        async (table) => (await strict.rows(`SELECT 1 FROM ${table}`)).length,
      ),
    );
  const before = await stored();
  expect(before).toEqual([6, 6, 6, 6]);
  for (const send of kinds) {
    const refused = await send();
    expect([refused.status, refused.body.code]).toEqual([429, 'RATE_LIMITED']);
    const retryAfter = Number(refused.headers.get('retry-after'));
    expect(retryAfter).toBeGreaterThan(3_500);
    expect(retryAfter).toBeLessThanOrEqual(3_600);
  }
  expect(await stored()).toEqual(before);
});

test('AC-82 DF-24: requests from the client address are accepted again after Retry-After', async () => {
  const browser = short.browser();
  const paths = ['/auth/email/resend', '/auth/password/forgot', '/staff/auth/password/forgot'];
  const requests = Array.from({ length: 30 }, (_, i) =>
    browser.post(paths[i % 3] ?? '', { email: newAddress() }),
  );
  expect((await Promise.all(requests)).every(({ status }) => status === 202)).toBe(true);
  const email = newAddress();
  const refused = await register(browser, email);
  expect(refused.status).toBe(429);
  expect(await short.rows(`SELECT 1 FROM citizen WHERE email = '${email}'`)).toEqual([]);
  await wait(Number(refused.headers.get('retry-after')) * 1000 + 100);
  expect((await register(browser, email)).status).toBe(202);
});

test('AC-82 DF-24: Retry-After never ends before the window does', async () => {
  const browser = short.browser('203.0.113.82');
  const before = new Set(await short.redis.keys(`${short.redisPrefix}:public-ip:*`));
  const forgot = () => browser.post('/auth/password/forgot', { email: newAddress() });
  await Promise.all(Array.from({ length: 30 }, forgot));
  const keys = await short.redis.keys(`${short.redisPrefix}:public-ip:*`);
  const key = keys.find((it) => !before.has(it)) ?? '';
  const left = () => short.redis.pTTL(key);
  expect(await left()).toBeGreaterThan(0);
  // Rounded to the nearest second, 1.0 to 1.5 s would become 1 s.
  while ((await left()) > 1_400) await wait(20);
  const refused = await forgot();
  expect(refused.status).toBe(429);
  expect(Number(refused.headers.get('retry-after')) * 1000).toBeGreaterThanOrEqual(await left());
});

test('AC-86 DF-32: wrong passwords at confirmation are limited and keep the link', async () => {
  const email = newAddress();
  const body = { email, password: PASSWORD, locale: 'uk' };
  await short.browser().post('/auth/register', body, 202);
  const token = await short.linkToken();
  const browser = short.browser();
  const confirm = (password: string) => browser.post('/auth/email/confirm', { token, password });
  for (let i = 0; i < 5; i++) expect((await confirm(WRONG)).body.code).toBe('INVALID_CREDENTIALS');
  const refused = await confirm(PASSWORD);
  expect(refused.status).toBe(429);
  await wait(Number(refused.headers.get('retry-after')) * 1000 + 100);
  expect((await confirm(PASSWORD)).status).toBe(200);
});

test('AC-NFR-13: Redis keys and values hold no address', async () => {
  const email = 'leak-check@example.test';
  await h.browser('203.0.113.7').post('/auth/login', { email, password: WRONG }, 401);
  await h.browser('203.0.113.7').post('/auth/password/forgot', { email }, 202);
  const keys = await h.redis.keys(`${h.redisPrefix}:*`);
  expect(keys.length).toBeGreaterThan(3);
  const values = await Promise.all(keys.map((key) => h.redis.get(key)));
  const dump = JSON.stringify([keys, values]);
  expect(dump).not.toMatch(/leak-check|example\.test|203\.0\.113/);
});
