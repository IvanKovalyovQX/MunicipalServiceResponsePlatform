import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { CITY_A, Harness, MINUTE, STAFF_PASSWORD, unitOf, type TestStaff } from './harness.ts';

let h: Harness;
beforeAll(async () => (h = await Harness.create()));
afterAll(() => h.close());

async function passwordStep({ email }: TestStaff) {
  h.advance(30_000);
  const browser = h.browser();
  const login = await browser.post('/staff/auth/login', { email, password: STAFF_PASSWORD }, 200);
  return { browser, next: login.body.next };
}

/** First sign-in up to the page that shows the recovery codes. */
async function setUp(person: TestStaff) {
  const { browser, next } = await passwordStep(person);
  expect(next).toBe('SETUP');
  const { secret } = (await browser.post('/staff/auth/2fa/setup', {}, 200)).body as {
    secret: string;
  };
  const confirmed = await browser.post('/staff/auth/2fa/confirm', { code: h.code(secret) }, 200);
  return { browser, secret, codes: confirmed.body.codes as string[] };
}

const acknowledge = '/staff/auth/2fa/recovery-codes/acknowledge';

test('AC-46 STF-04: password and code open the portal with role, city and unit', async () => {
  const person = await h.staff('EXECUTOR');
  const { browser, next } = await passwordStep(person);
  expect(next).toBe('VERIFY');
  await browser.get('/staff/me', 401);
  const { body } = await browser.post('/staff/auth/2fa', { code: h.code(person.secret) }, 200);
  expect(body).toMatchObject({ role: 'EXECUTOR', city: CITY_A.city, units: [unitOf(CITY_A)] });
  expect(browser.cookies.has('__Host-msrp_staff_challenge')).toBe(false);
  await browser.get('/staff/me', 200);
  await browser.post('/staff/auth/logout', {}, 204);
  expect((await passwordStep(person)).next).toBe('VERIFY');
});

test('STF-04 STF-05: the first sign-in sets up 2FA and shows ten codes once', async () => {
  const person = await h.staff('EXECUTOR', CITY_A, { enrolled: false });
  const { browser, codes } = await setUp(person);
  expect(new Set(codes).size).toBe(10);
  await browser.get('/staff/me', 401);
  await browser.post(acknowledge, {}, 200);
  await browser.get('/staff/me', 200);
  const stored = JSON.stringify(await h.rows('SELECT * FROM recovery_code'));
  for (const code of codes) expect(stored).not.toContain(code);
});

test('AC-45 DF-20: an abandoned setup starts again with a new key and codes', async () => {
  const person = await h.staff('EXECUTOR', CITY_A, { enrolled: false });
  const abandoned = await setUp(person);
  const second = await setUp(person);
  expect(second.secret).not.toBe(abandoned.secret);
  await abandoned.browser.post(acknowledge, {}, 400);
  await second.browser.post(acknowledge, {}, 200);
  const { browser } = await passwordStep(person);
  const [oldCode = '', newCode = ''] = [abandoned.codes[0], second.codes[0]];
  await browser.post('/staff/auth/2fa', { recoveryCode: oldCode }, 401);
  await browser.post('/staff/auth/2fa', { code: h.code(abandoned.secret) }, 401);
  await browser.post('/staff/auth/2fa', { recoveryCode: newCode }, 200);
});

test('STF-04: an enrolled account cannot be set up again with the password alone', async () => {
  const { browser } = await passwordStep(await h.staff('EXECUTOR'));
  await browser.post('/staff/auth/2fa/setup', {}, 400);
  await browser.post(acknowledge, {}, 400);
});

/**
 * Sends the requests while the row that decides is locked, and releases it when all of them wait.
 * So the outcome never depends on their speed, and an update that is not atomic lets both in.
 */
async function sendTogether(
  table: 'staff' | 'recovery_code',
  requests: readonly (() => Promise<{ readonly status: number }>)[],
): Promise<number[]> {
  const replies = await h.context.db.transaction(async (tx) => {
    await tx.execute(sql.raw(`SELECT 1 FROM ${table} FOR UPDATE`));
    const sent = Promise.all(requests.map((send) => send()));
    const waiting = `SELECT 1 FROM pg_stat_activity
      WHERE datname = current_database() AND wait_event_type = 'Lock'`;
    await vi.waitUntil(async () => (await h.rows(waiting)).length === requests.length);
    return { sent };
  });
  return (await replies.sent).map(({ status }) => status).sort();
}

test('AC-47 STF-04: a code works once, also when it is sent twice in parallel', async () => {
  const person = await h.staff('EXECUTOR');
  const [one, two] = [await passwordStep(person), await passwordStep(person)];
  const code = h.code(person.secret);
  const statuses = await sendTogether(
    'staff',
    [one, two].map((step) => () => step.browser.post('/staff/auth/2fa', { code })),
  );
  expect(statuses).toEqual([200, 401]);
  const browser = h.browser();
  const { email } = person;
  await browser.post('/staff/auth/login', { email, password: STAFF_PASSWORD }, 200);
  await browser.post('/staff/auth/2fa', { code }, 401);
});

test('AC-48 STF-05: a recovery code works once, another one still works', async () => {
  const person = await h.staff('EXECUTOR', CITY_A, { enrolled: false });
  const { browser, codes } = await setUp(person);
  await browser.post(acknowledge, {}, 200);
  const [first = '', second = ''] = codes;
  const steps = [await passwordStep(person), await passwordStep(person)];
  const statuses = await sendTogether(
    'recovery_code',
    steps.map((step) => () => step.browser.post('/staff/auth/2fa', { recoveryCode: first })),
  );
  expect(statuses).toEqual([200, 401]);
  const next = await passwordStep(person);
  await next.browser.post('/staff/auth/2fa', { recoveryCode: first }, 401);
  await next.browser.post('/staff/auth/2fa', { recoveryCode: second.toLowerCase() }, 200);
});

test('AC-49 DF-21: after five wrong codes the right one is refused', async () => {
  const person = await h.staff('EXECUTOR');
  const { browser } = await passwordStep(person);
  const right = h.code(person.secret);
  const wrong = right === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) await browser.post('/staff/auth/2fa', { code: wrong }, 401);
  const refused = await browser.post('/staff/auth/2fa', { code: right }, 429);
  expect(refused.body.code).toBe('RATE_LIMITED');
  expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(0);
  expect(await h.rows(`SELECT 1 FROM session WHERE account_id = '${person.id}'`)).toEqual([]);
});

test('AC-49 DF-21: changing the client address does not give more attempts', async () => {
  const person = await h.staff('EXECUTOR');
  const { browser } = await passwordStep(person);
  const statuses: number[] = [];
  for (let i = 0; i < 7; i++) {
    const other = h.browser();
    for (const [key, value] of browser.cookies) other.cookies.set(key, value);
    statuses.push((await other.post('/staff/auth/2fa', { code: 'abcdef' })).status);
  }
  expect(statuses).toEqual([401, 401, 401, 401, 401, 429, 429]);
});

test('DF-21: the code step ends after 10 minutes', async () => {
  const person = await h.staff('EXECUTOR');
  const { browser } = await passwordStep(person);
  h.advance(10 * MINUTE);
  const late = await browser.post('/staff/auth/2fa', { code: h.code(person.secret) }, 400);
  expect(late.body.code).toBe('TOKEN_INVALID');
});

test('STF-04: a staff session ends after 30 idle minutes and after 12 hours', async () => {
  const idle = await h.signedIn(await h.staff('EXECUTOR'));
  h.advance(30 * MINUTE);
  await idle.get('/staff/me', 401);
  const busy = await h.signedIn(await h.staff('EXECUTOR'));
  for (let i = 0; i < 35; i++) {
    h.advance(20 * MINUTE);
    await busy.get('/staff/me', 200);
  }
  h.advance(20 * MINUTE);
  await busy.get('/staff/me', 401);
});

test('AC-88 AC-89 DF-33: a request starts the idle time again, but not the 12 hours', async () => {
  const browser = await h.signedIn(await h.staff('PORTAL_ADMIN'));
  const left = async () =>
    (await browser.get('/staff/me', 200)).body.session as { endsInSeconds: number };
  const first = await left();
  expect(first).toMatchObject({ idleSeconds: 1800, warningSeconds: 300 });
  for (let i = 0; i < 2; i++) {
    h.advance(29 * MINUTE);
    expect(await left()).toMatchObject({ idleSeconds: 1800 });
  }
  const { endsInSeconds } = await left();
  expect(first.endsInSeconds - endsInSeconds).toBeGreaterThanOrEqual(58 * 60);
  h.advance(30 * MINUTE);
  await browser.get('/staff/me', 401);
});
