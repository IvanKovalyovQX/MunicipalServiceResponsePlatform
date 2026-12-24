import type { AccessRequestPage, StaffRole } from '@msrp/contracts';
import type { Notice } from '@msrp/contracts/internal';
import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  CITY_A,
  CITY_B,
  Harness,
  newAddress,
  STAFF_PASSWORD,
  tokenOf,
  unitOf,
  type Browser,
} from './harness.ts';

let h: Harness;
let portalAdmin: Browser;
let platformAdmin: Browser;
beforeAll(async () => {
  h = await Harness.create();
  portalAdmin = await h.signedIn(await h.staff('PORTAL_ADMIN'));
  platformAdmin = await h.signedIn(await h.staff('PLATFORM_ADMIN'));
});
afterAll(() => h.close());

async function request(role: StaffRole = 'EXECUTOR', city = CITY_A, email = newAddress('petro')) {
  const unitIds = role === 'EXECUTOR' ? [unitOf(city).id] : undefined;
  const body = { name: 'Petro', email, cityId: city.city.id, role, unitIds, locale: 'en' };
  await h.browser().post('/staff/access-requests', body, 202);
  return email;
}

const decide = (approver: Browser, id: string, body: object) =>
  approver.post(`/staff/access-requests/${id}/decision`, body);
const approve = { decision: 'APPROVE' };

async function decisionNotice(id: string) {
  const res = await fetch(`${h.url}/internal/access-requests/${id}/notice`, {
    headers: { 'x-msrp-service-token': h.tokens.notification },
  });
  return { status: res.status, notice: (await res.json()) as Notice };
}
const pendingOf = async (email: string) => {
  const { body } = await platformAdmin.get('/staff/access-requests?limit=100', 200);
  return (body as unknown as AccessRequestPage).items.filter((item) => item.email === email);
};

test('AC-35 STF-03 STF-04: approved with other units, then password, 2FA and portal', async () => {
  const email = await request();
  const { id } = await h.pendingRequest(portalAdmin, email);
  const unit = unitOf(CITY_A, 1);
  const decided = await decide(portalAdmin, id, { ...approve, unitIds: [unit.id] });
  expect(decided).toMatchObject({ status: 200, body: { status: 'APPROVED', units: [unit] } });
  expect(await pendingOf(email)).toEqual([]);

  const { notice } = await decisionNotice(id);
  expect(notice).toMatchObject({
    template: 'staff-access-approved',
    recipient: email,
    locale: 'en',
    linkValidHours: 72,
  });
  const browser = h.browser();
  const password = STAFF_PASSWORD;
  await browser.post('/staff/auth/password/reset', { token: tokenOf(notice), password }, 204);
  expect((await decisionNotice(id)).status).toBe(410);
  await browser.post('/staff/auth/login', { email, password }, 200);
  const { secret } = (await browser.post('/staff/auth/2fa/setup', {}, 200)).body;
  await browser.post('/staff/auth/2fa/confirm', { code: h.code(String(secret)) }, 200);
  await browser.post('/staff/auth/2fa/recovery-codes/acknowledge', {}, 200);
  const { body } = await browser.get('/staff/me', 200);
  expect(body).toMatchObject({ role: 'EXECUTOR', city: CITY_A.city, units: [unit] });
});

test('AC-33 STF-02: a pending or rejected applicant has no way in', async () => {
  const email = await request();
  const { id } = await h.pendingRequest(portalAdmin, email);
  for (const state of ['pending', 'rejected']) {
    if (state === 'rejected') await decide(portalAdmin, id, { decision: 'REJECT' });
    const before = await h.countEmails();
    const login = await h.browser().post('/staff/auth/login', { email, password: STAFF_PASSWORD });
    expect([login.status, login.body.code]).toEqual([401, 'INVALID_CREDENTIALS']);
    await h.browser().post('/staff/auth/password/forgot', { email }, 202);
    expect(await h.countEmails()).toBe(before);
  }
});

test('AC-34 DF-08 DF-17: a repeated request is neutral and creates nothing', async () => {
  const email = await request();
  await request('EXECUTOR', CITY_A, email);
  expect((await h.lastNotice())?.notice).toMatchObject({
    template: 'staff-request-pending',
    recipient: email,
  });
  expect(await pendingOf(email)).toHaveLength(1);

  const { email: known } = await h.staff('EXECUTOR');
  await request('EXECUTOR', CITY_A, known);
  expect((await h.lastNotice())?.notice).toMatchObject({
    template: 'staff-account-exists',
    recipient: known,
  });
  expect(await pendingOf(known)).toEqual([]);
});

test('AC-36 NOT-05: a rejection carries the reason, and a new request is possible', async () => {
  const email = await request();
  const { id } = await h.pendingRequest(portalAdmin, email);
  await decide(portalAdmin, id, { decision: 'REJECT', reason: ' Unknown person ' });
  expect(await decisionNotice(id)).toMatchObject({
    status: 200,
    notice: { template: 'staff-access-rejected', locale: 'en', reason: 'Unknown person' },
  });
  await request('EXECUTOR', CITY_A, email);
  expect(await pendingOf(email)).toHaveLength(1);
});

test('AC-37 DF-17: of two decisions at the same moment one applies', async () => {
  const email = await request();
  const { id } = await h.pendingRequest(portalAdmin, email);
  const replies = await Promise.all([
    decide(portalAdmin, id, approve),
    decide(platformAdmin, id, { decision: 'REJECT' }),
  ]);
  expect(replies.map(({ status }) => status).sort()).toEqual([200, 409]);
  const late = await decide(platformAdmin, id, approve);
  expect([late.status, late.body.code]).toEqual([409, 'CONFLICT']);
  const events = await h.rows(`SELECT 1 FROM outbox WHERE payload->>'accessRequestId' = '${id}'`);
  expect(events).toHaveLength(1);
});

test('AC-38 ROLE-02 DF-15: a portal admin decides only for own city and lower roles', async () => {
  const own = await request();
  const others = [await request('CONTROLLER', CITY_B), await request('PORTAL_ADMIN')];
  const { body } = await portalAdmin.get('/staff/access-requests?limit=100', 200);
  const seen = (body as unknown as AccessRequestPage).items.map(({ email }) => email);
  expect(seen).toContain(own);
  for (const email of others) expect(seen).not.toContain(email);

  const { id } = await h.pendingRequest(portalAdmin, own);
  const calls: [string, object][] = [
    [id, { ...approve, role: 'PORTAL_ADMIN' }],
    [id, { ...approve, cityId: CITY_B.city.id, unitIds: [unitOf(CITY_B).id] }],
  ];
  for (const email of others) {
    calls.push([(await h.pendingRequest(platformAdmin, email)).id, approve]);
  }
  for (const [requestId, decision] of calls) {
    const refused = await decide(portalAdmin, requestId, decision);
    expect([refused.status, refused.body.code]).toEqual([403, 'FORBIDDEN']);
  }
  for (const email of [own, ...others]) expect(await pendingOf(email)).toHaveLength(1);
});

test('STF-01: units of another city, and lists for executors, are refused', async () => {
  const body = {
    name: 'Petro',
    email: newAddress(),
    cityId: CITY_A.city.id,
    role: 'EXECUTOR',
    unitIds: [unitOf(CITY_B).id],
    locale: 'uk',
  };
  await h.browser().post('/staff/access-requests', body, 400);
  const executor = await h.signedIn(await h.staff('EXECUTOR'));
  await executor.get('/staff/access-requests', 403);
  await executor.get('/staff/accounts', 403);
});
