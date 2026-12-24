import type { StaffAccount, StaffMe } from '@msrp/contracts';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, expect, test } from 'vitest';
import { staff } from '../../src/infrastructure/schema.ts';
import { CITY_A, Harness, newAddress, unitOf } from './harness.ts';

let h: Harness;
beforeAll(async () => (h = await Harness.create()));
afterAll(() => h.close());
afterEach(() => void (h.state.geoIsDown = false));

const NO_NAME = { uk: '—', en: '—' };

test('AC-29 DF-09 STF-04: without geo-service, staff see their units and a dash for the city', async () => {
  const person = await h.staff('EXECUTOR');
  h.state.geoIsDown = true;
  const browser = await h.signedIn(person);
  const me = (await browser.get('/staff/me', 200)).body as unknown as StaffMe;
  expect(me).toMatchObject({
    role: 'EXECUTOR',
    city: { id: CITY_A.city.id, name: NO_NAME },
    units: [unitOf(CITY_A)],
  });
  h.state.geoIsDown = false;
  const { body } = await browser.get('/staff/me', 200);
  expect(body).toMatchObject({ city: CITY_A.city, units: [unitOf(CITY_A)] });
});

test('STF-03 STF-06: a saved block and a saved rejection are reported as done', async () => {
  const root = await h.signedIn(await h.staff('PLATFORM_ADMIN'));
  const target = await h.staff('CONTROLLER');
  const email = newAddress();
  const form = { name: 'Petro', email, cityId: CITY_A.city.id, role: 'CONTROLLER', locale: 'uk' };
  await h.browser().post('/staff/access-requests', form, 202);
  const { id } = await h.pendingRequest(root, email);

  h.state.geoIsDown = true;
  const blocked = await root.post(`/staff/accounts/${target.id}/block`, {}, 200);
  expect(blocked.body as unknown as StaffAccount).toMatchObject({
    status: 'BLOCKED',
    city: { id: CITY_A.city.id },
  });
  await root.post(`/staff/access-requests/${id}/decision`, { decision: 'REJECT' }, 200);
  await root.get('/staff/accounts', 200);
});

test('AC-29 DF-09: without geo-service no role with a city is saved', async () => {
  const admin = await h.signedIn(await h.staff('PORTAL_ADMIN'));
  const person = await h.staff('EXECUTOR');
  h.state.geoIsDown = true;
  const body = { role: 'EXECUTOR', unitIds: [unitOf(CITY_A, 1).id] };
  const refused = await admin.call('PUT', `/staff/accounts/${person.id}/role`, body, 502);
  expect(refused.body.code).toBe('UPSTREAM_UNAVAILABLE');
  const rows = await h.rows(`SELECT unit_id FROM staff_role WHERE staff_id = '${person.id}'`);
  expect(rows).toEqual([{ unit_id: unitOf(CITY_A).id }]);
});

test('D-04: a link requested while the account is being blocked does not survive', async () => {
  const { id, email } = await h.staff('CONTROLLER');
  let recovery: Promise<unknown> = Promise.resolve();
  await h.context.db.transaction(async (tx) => {
    await tx.update(staff).set({ status: 'BLOCKED' }).where(eq(staff.id, id));
    recovery = h.browser().post('/staff/auth/password/forgot', { email }, 202);
    // Long enough for the request to reach the locked row.
    await new Promise((resolve) => setTimeout(resolve, 300));
  });
  await recovery;
  expect(await h.rows(`SELECT 1 FROM email_request WHERE account_id = '${id}'`)).toEqual([]);
});
