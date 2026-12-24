import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, MINUTE, PASSWORD, type Browser } from './harness.ts';

let h: Harness;
beforeAll(async () => (h = await Harness.create()));
afterAll(() => h.close());

async function signIn(email: string): Promise<Browser> {
  const browser = h.browser();
  await browser.post('/auth/login', { email, password: PASSWORD }, 200);
  return browser;
}

test('AC-27 AC-28 AC-83 PRV-07: only the ID and the deletion time remain', async () => {
  const email = await h.resident();
  const [one, two] = [await signIn(email), await signIn(email)];
  const { id } = (await one.get('/me', 200)).body as { id: string };
  for (let i = 0; i < 3; i++) await h.browser().post('/auth/password/forgot', { email }, 202);
  await h.browser().post('/auth/login', { email, password: 'wrong-password-1' }, 401);
  expect(await keysOf()).not.toEqual([]);

  await one.call('DELETE', '/me', undefined, 204);
  await one.get('/me', 401);
  await two.get('/me', 401);

  const [row] = await h.rows(`SELECT * FROM citizen WHERE id = '${id}'`);
  expect(
    Object.entries(row ?? {})
      .filter(([, value]) => value !== null)
      .map(([key]) => key),
  ).toEqual(['id', 'deleted_at']);
  for (const table of ['session', 'email_request']) {
    expect(await h.rows(`SELECT 1 FROM ${table} WHERE account_id = '${id}'`)).toEqual([]);
  }
  expect(await h.rows(`SELECT 1 FROM citizen_identity WHERE citizen_id = '${id}'`)).toEqual([]);
  const events = await h.rows(`SELECT payload FROM outbox WHERE type = 'citizen.deleted.v1'`);
  expect(events).toEqual([{ payload: { citizenId: id } }]);

  // Neutral, not 429: the counters of the address went with the account.
  await h.browser().post('/auth/password/forgot', { email }, 202);
  expect(await h.rows('SELECT 1 FROM email_request')).toEqual([]);

  await h.resident(email);
  const again = await signIn(email);
  expect((await again.get('/me', 200)).body.id).not.toBe(id);
});

/** Counters that belong to an address, without the counters of client IPs. */
async function keysOf(): Promise<string[]> {
  const keys = await h.redis.keys(`${h.redisPrefix}:*`);
  return keys.filter((key) => !/:(public-ip|login-ip):/.test(key));
}

test('AC-29 PRV-07: deletion needs a sign-in within the last 10 minutes', async () => {
  const email = await h.resident();
  const old = await signIn(email);
  h.advance(11 * MINUTE);
  const refused = await old.call('DELETE', '/me');
  expect([refused.status, refused.body.code]).toEqual([403, 'REAUTH_REQUIRED']);
  await old.get('/me', 200);
  const fresh = await signIn(email);
  h.advance(9 * MINUTE);
  await fresh.call('DELETE', '/me', undefined, 204);
});

test('PRV-07: deleting does not touch a staff account with the same address', async () => {
  const person = await h.staff('CONTROLLER');
  await h.resident(person.email);
  const resident = await signIn(person.email);
  const colleague = await h.signedIn(person);
  await resident.call('DELETE', '/me', undefined, 204);
  await colleague.get('/staff/me', 200);
});
