import type { StaffAccountPage } from '@msrp/contracts';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { CITY_A, CITY_B, Harness, newAddress, PASSWORD, unitOf, type Browser } from './harness.ts';

const GATEWAY_LIMIT_MS = 5_000;
const [FIRST, SECOND] = [unitOf(CITY_A, 0), unitOf(CITY_A, 6)];

let h: Harness;
let admin: Browser;
beforeAll(async () => {
  h = await Harness.create();
  admin = await h.signedIn(await h.staff('PORTAL_ADMIN'));
});
beforeEach(() => h.catalog.reset());
afterAll(() => h.close());

const form = (role: string, email: string) => ({
  ...{ name: 'Petro', email, cityId: CITY_A.city.id, locale: 'uk', role },
  ...(role === 'EXECUTOR' ? { unitIds: [FIRST.id] } : {}),
});
async function pending(role: string) {
  const email = newAddress('petro');
  await h.browser().post('/staff/access-requests', form(role, email), 202);
  return (await h.pendingRequest(admin, email)).id;
}
async function inTime<T>(work: Promise<T>): Promise<T> {
  const startedAt = performance.now();
  const result = await work;
  expect(performance.now() - startedAt).toBeLessThan(GATEWAY_LIMIT_MS);
  return result;
}
const stored = () =>
  h.rows(`SELECT (SELECT count(*) FROM access_request) AS requests, (SELECT count(*) FROM staff) AS staff,
    (SELECT string_agg(r::text, ',' ORDER BY r::text) FROM staff_role r) AS roles`);

test('AC-26 DF-09 DF-10: units that cannot be checked are listed, kept and not saved', async () => {
  const unitIds = [FIRST.id, SECOND.id];
  const person = await h.staff('EXECUTOR', CITY_A, { unitIds });
  const path = `/staff/accounts/${person.id}/role`;
  const list = async () => {
    const { body } = await admin.get('/staff/accounts?limit=100', 200);
    return (body as unknown as StaffAccountPage).items.find(({ id }) => id === person.id)?.units;
  };
  h.forgetUnits();
  h.catalog.mode = 'down';
  const unchecked = [...unitIds].sort().map((id) => ({ id, state: 'UNCHECKED' }));
  expect(await list()).toEqual(unchecked);
  const before = await stored();
  const refused = await admin.call('PUT', path, { role: 'EXECUTOR', unitIds }, 502);
  expect(refused.body.code).toBe('UPSTREAM_UNAVAILABLE');
  expect(await stored()).toEqual(before);

  h.catalog.mode = 'works';
  expect(await list()).toEqual([FIRST, SECOND]);
  await admin.call('PUT', path, { role: 'EXECUTOR', unitIds }, 200);
  expect(await stored()).toEqual(before);
  // Names that were seen once stay available during the next outage.
  h.catalog.mode = 'down';
  expect(await list()).toEqual([FIRST, SECOND]);
});

test.each(['down', 'hangs'] as const)(
  'AC-27 DF-09: while the catalog %s, only executor roles have to wait',
  async (mode) => {
    const [executor, first, second] = [
      await pending('EXECUTOR'),
      await pending('CONTROLLER'),
      await pending('CONTROLLER'),
    ];
    const controller = await h.staff('CONTROLLER');
    const person = await h.staff('EXECUTOR');
    const resident = await h.resident();
    h.forgetUnits();
    h.catalog.mode = mode;
    h.catalog.calls = 0;

    await inTime(h.browser().post('/auth/login', { email: resident, password: PASSWORD }, 200));
    const decide = (id: string, decision: string, status: number) =>
      inTime(admin.post(`/staff/access-requests/${id}/decision`, { decision }, status));
    await decide(first, 'APPROVE', 200);
    await decide(second, 'REJECT', 200);
    for (const action of ['block', 'unblock', '2fa-reset']) {
      await inTime(admin.post(`/staff/accounts/${controller.id}/${action}`, {}, 200));
    }
    const submit = (role: string, status: number) =>
      inTime(h.browser().post('/staff/access-requests', form(role, newAddress()), status));
    await submit('CONTROLLER', 202);
    // None of these needs a unit, so the catalog was not even asked.
    expect(h.catalog.calls).toBe(0);

    await inTime(h.signedIn(person));
    await inTime(admin.get('/staff/access-requests', 200));
    await inTime(admin.get('/staff/accounts', 200));
    await inTime(admin.post(`/staff/accounts/${person.id}/block`, {}, 200));
    const before = await stored();
    const refusals = [await submit('EXECUTOR', 502), await decide(executor, 'APPROVE', 502)];
    expect(refusals.map(({ body }) => body.code)).toEqual(Array(2).fill('UPSTREAM_UNAVAILABLE'));
    expect(await stored()).toEqual(before);
  },
  60_000,
);

test('AC-27 DF-09: a slow catalog is waited for once, so a saved change is not reported as failed', async () => {
  const request = await pending('EXECUTOR');
  const person = await h.staff('EXECUTOR');
  h.forgetUnits();
  h.catalog.beforeAnswer = () => new Promise((resolve) => setTimeout(resolve, 2_600));
  h.catalog.calls = 0;
  const unitIds = [FIRST.id, SECOND.id];
  const [approved, changed] = await Promise.all([
    inTime(admin.post(`/staff/access-requests/${request}/decision`, { decision: 'APPROVE' }, 200)),
    inTime(
      admin.call('PUT', `/staff/accounts/${person.id}/role`, { role: 'EXECUTOR', unitIds }, 200),
    ),
  ]);
  expect(approved.body.units).toEqual([FIRST]);
  expect(changed.body.units).toEqual([FIRST, SECOND]);
  expect(h.catalog.calls).toBe(2);
});

test('AC-NFR-01 NFR-04: a staff list asks once for each city, whatever its length', async () => {
  for (let i = 0; i < 6; i += 1) await h.staff('EXECUTOR', i % 2 ? CITY_A : CITY_B);
  const platform = await h.signedIn(await h.staff('PLATFORM_ADMIN'));
  h.catalog.calls = 0;
  await platform.get('/staff/accounts?limit=100', 200);
  expect(h.catalog.calls).toBe(2);
});
