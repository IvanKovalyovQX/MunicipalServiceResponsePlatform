import { randomBytes, randomUUID } from 'node:crypto';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { cleanRestoredIdentity, type RestoredIdentity } from '../../src/application/restore.ts';
import { TotpCipher } from '../../src/infrastructure/secrets.ts';
import { hashRecoveryCode } from '../../src/infrastructure/totp.ts';
import { CITY_A, Harness, HOUR, PASSWORD, STAFF_PASSWORD } from './harness.ts';

let h: Harness;
beforeEach(async () => (h = await Harness.create()));
afterEach(() => h.close());

const DELETED_AT = new Date('2026-12-20T08:15:30.123Z');
const ago = (hours: number, ms = 0) => new Date(h.now.getTime() - hours * HOUR + ms);
const clean = (input: Partial<RestoredIdentity> = {}) =>
  cleanRestoredIdentity(
    h.databaseUrl,
    { deleted: [], dataEventsFrom: ago(24), emailEventsFrom: ago(24), ...input },
    { now: () => h.now },
  );
const signIn = async (email: string) => {
  const browser = h.browser();
  await browser.post('/auth/login', { email, password: PASSWORD }, 200);
  return browser;
};
const idOf = async (email: string) =>
  String((await h.rows(`SELECT id FROM citizen WHERE email = '${email}'`))[0]?.id);
/** Every row of the database but the time stamps of the relay. */
async function everything(): Promise<string> {
  const tables = await h.rows<{ name: string }>(
    `SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`,
  );
  const parts = [];
  for (const { name } of tables) {
    parts.push(name, await h.rows(`SELECT to_jsonb(t) AS row FROM ${name} t ORDER BY 1`));
  }
  return JSON.stringify(parts);
}

test('AC-04 PRV-07: a listed account is erased as DELETE erases it, with the original time, and publishes one event', async () => {
  const [byHand, listed] = [await h.resident(), await h.resident()];
  const ids = [await idOf(byHand), await idOf(listed)];
  const browser = await signIn(byHand);
  await signIn(listed);
  for (const email of [byHand, listed]) {
    await h.browser().post('/auth/password/forgot', { email }, 202);
    await h.rows(`INSERT INTO citizen_identity VALUES ('google', '${email}', (
      SELECT id FROM citizen WHERE email = '${email}'))`);
  }
  await browser.call('DELETE', '/me', undefined, 204);
  // It needs no recent sign-in of the resident and no Redis: the function is given neither.
  h.advance(HOUR);
  const result = await clean({ deleted: [{ id: ids[1] ?? '', deletedAt: DELETED_AT }] });
  expect(result).toMatchObject({ erased: 1, remembered: 0 });

  const states = [];
  for (const id of ids) {
    const [row] = await h.rows(`SELECT * FROM citizen WHERE id = '${id}'`);
    const filled = Object.entries(row ?? {}).filter(([, value]) => value !== null);
    states.push({
      filled: filled.map(([name]) => name),
      sessions: await h.rows(`SELECT 1 FROM session WHERE account_id = '${id}'`),
      requests: await h.rows(`SELECT 1 FROM email_request WHERE account_id = '${id}'`),
      identities: await h.rows(`SELECT 1 FROM citizen_identity WHERE citizen_id = '${id}'`),
      events: await h.rows(`SELECT type, payload - 'citizenId' AS rest FROM outbox
        WHERE payload->>'citizenId' = '${id}' AND published_at IS NULL`),
    });
  }
  expect(states[0]).toMatchObject({ filled: ['id', 'deleted_at'], sessions: [], identities: [] });
  expect(states[0]?.events).toHaveLength(1);
  expect(states[1]).toEqual(states[0]);
  const [erased] = await h.rows(`SELECT deleted_at FROM citizen WHERE id = '${ids[1]}'`);
  expect(new Date(String(erased?.deleted_at))).toEqual(DELETED_AT);
  await h.browser().post('/auth/login', { email: listed, password: PASSWORD }, 401);
  await h.resident(listed);
});

test('AC-04: an account already deleted is untouched; an unknown ID is saved with ID and time only', async () => {
  const email = await h.resident();
  const id = await idOf(email);
  await (await signIn(email)).call('DELETE', '/me', undefined, 204);
  const before = await h.rows(`SELECT * FROM citizen WHERE id = '${id}'`);
  const unknown = randomUUID();
  const deleted = [id, unknown].map((it) => ({ id: it, deletedAt: DELETED_AT }));
  expect(await clean({ deleted })).toMatchObject({ erased: 0, remembered: 1 });
  expect(await h.rows(`SELECT * FROM citizen WHERE id = '${id}'`)).toEqual(before);
  const [saved] = await h.rows(`SELECT * FROM citizen WHERE id = '${unknown}'`);
  const filled = Object.entries(saved ?? {}).filter(([, value]) => value !== null);
  expect(filled.map(([name]) => name)).toEqual(['id', 'deleted_at']);
  // `media` is saved after `identity` and may know this account.
  const events = await h.rows(
    `SELECT payload FROM outbox WHERE payload->>'citizenId' = '${unknown}'`,
  );
  expect(events).toEqual([{ payload: { citizenId: unknown } }]);
});

test('AC-04: a second call changes nothing and adds no event', async () => {
  const email = await h.resident();
  const deleted = [await idOf(email), randomUUID()].map((id) => ({ id, deletedAt: DELETED_AT }));
  await clean({ deleted });
  const once = await everything();
  expect(await clean({ deleted })).toMatchObject({
    erased: 0,
    remembered: 0,
    sessions: 0,
    links: 0,
  });
  expect(await everything()).toBe(once);
});

test('AC-05 NFR-07: all sessions are revoked, second steps consumed, unused links cancelled; a new sign-in and a new link work', async () => {
  const [email, person] = [await h.resident(), await h.staff('PORTAL_ADMIN')];
  const [resident, colleague] = [await signIn(email), await h.signedIn(person)];
  const waiting = await h.staff('CONTROLLER');
  const half = h.browser();
  await half.post('/staff/auth/login', { email: waiting.email, password: STAFF_PASSWORD }, 200);
  await h.browser().post('/auth/password/forgot', { email }, 202);
  const old = await h.linkToken();
  await resident.get('/me', 200);
  await colleague.get('/staff/me', 200);

  expect(await clean()).toMatchObject({ sessions: 2, links: 1 });
  await resident.get('/me', 401);
  await colleague.get('/staff/me', 401);
  const step = await half.post('/staff/auth/2fa', { code: h.code(waiting.secret) });
  // Not 401, which a wrong code would get.
  expect([step.status, step.body.code]).toEqual([400, 'TOKEN_INVALID']);
  const reset = { token: old, password: 'Other-Harbor-2026' };
  const refused = await h.browser().post('/auth/password/reset', reset);
  expect([refused.status, refused.body.code]).toEqual([400, 'TOKEN_INVALID']);

  await (await signIn(email)).get('/me', 200);
  await (await h.signedIn(person)).get('/staff/me', 200);
  await h.browser().post('/auth/password/forgot', { email }, 202);
  const token = await h.linkToken();
  await h.browser().post('/auth/password/reset', { ...reset, token }, 204);
});

test('AC-05: passwords, blocks, roles, 2FA and recovery codes are unchanged', async () => {
  const [person, blocked] = [await h.staff('EXECUTOR', CITY_A), await h.staff('CONTROLLER')];
  await h.rows(`UPDATE staff SET status = 'BLOCKED' WHERE id = '${blocked.id}'`);
  await h.rows(`INSERT INTO recovery_code VALUES ('${person.id}', 'hash', NULL)`);
  const read = async () =>
    JSON.stringify([
      await h.rows('SELECT * FROM staff ORDER BY id'),
      await h.rows('SELECT * FROM staff_role ORDER BY staff_id'),
      await h.rows('SELECT * FROM recovery_code'),
      await h.rows('SELECT * FROM staff_audit_log'),
    ]);
  const before = await read();
  await clean();
  expect(await read()).toBe(before);
});

test('AC-06 AC-07: publication marks of identity rows follow the window', async () => {
  const [data, email] = [ago(30), ago(24)];
  const at = (time: Date, ms: number) => new Date(time.getTime() + ms);
  const rows = [
    // Type, time, published before, published afterwards.
    ['citizen.deleted.v1', ago(5000), true, false],
    ['staff.access-changed.v1', at(data, -1), true, true],
    ['staff.access-changed.v1', data, true, false],
    ['identity.email-requested.v1', at(email, -1), false, true],
    ['identity.email-requested.v1', at(email, -1), true, true],
    ['identity.email-requested.v1', email, true, false],
    ['staff.access-decided.v1', at(email, -1), false, true],
    ['staff.access-decided.v1', at(email, 1), true, false],
  ] as const;
  const ids = [];
  for (const [type, time, isPublished] of rows) {
    const id = randomUUID();
    ids.push(id);
    await h.rows(`INSERT INTO outbox VALUES ('${id}', '${type}', '{}', '${randomUUID()}',
      '${time.toISOString()}', ${isPublished ? `'${time.toISOString()}'` : 'NULL'})`);
  }
  const result = await clean({ dataEventsFrom: data, emailEventsFrom: email });
  expect(result).toMatchObject({ events: 4, droppedEmailEvents: 2 });
  const marks = await h.rows(`SELECT id, published_at IS NOT NULL AS mark FROM outbox`);
  expect(ids.map((id) => marks.find((it) => it.id === id)?.mark)).toEqual(
    rows.map(([, , , isPublished]) => isPublished),
  );
});

test('AC-05: a failure in the middle leaves the database unchanged', async () => {
  const email = await h.resident();
  await signIn(email);
  await h.rows(`CREATE FUNCTION test_fail() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN RAISE EXCEPTION 'test'; END $$`);
  await h.rows(`CREATE TRIGGER test_fail BEFORE INSERT ON outbox
    FOR EACH ROW EXECUTE FUNCTION test_fail()`);
  const before = await everything();
  const deleted = [{ id: await idOf(email), deletedAt: DELETED_AT }];
  await expect(clean({ deleted })).rejects.toThrow();
  expect(await everything()).toBe(before);
});

test('AC-03: with another TOTP key a code is refused without a server error, and a recovery code works', async () => {
  const person = await h.staff('PLATFORM_ADMIN');
  await h.signedIn(person);
  const recovery = 'ABCD-EFGH-JKLM';
  await h.rows(
    `INSERT INTO recovery_code VALUES ('${person.id}', '${hashRecoveryCode(recovery)}', NULL)`,
  );
  const known = h.context.cipher;
  const credentials = { email: person.email, password: STAFF_PASSWORD };
  const step = async (body: object) => {
    h.advance(30_000);
    const browser = h.browser();
    await browser.post('/staff/auth/login', credentials, 200);
    return browser.post('/staff/auth/2fa', body);
  };
  for (const keyId of ['1', '2']) {
    const cipher = new TotpCipher(randomBytes(32).toString('base64url'), keyId);
    Object.assign(h.context, { cipher });
    h.advance(30_000);
    expect((await step({ code: h.code(person.secret, 1) })).status, keyId).toBe(401);
  }
  expect((await step({ recoveryCode: recovery })).status).toBe(200);
  // The same kind of code is right with the kept key.
  Object.assign(h.context, { cipher: known });
  h.advance(30_000);
  expect((await step({ code: h.code(person.secret, 1) })).status).toBe(200);
});
