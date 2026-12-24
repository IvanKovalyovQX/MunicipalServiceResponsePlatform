import { afterAll, beforeAll, expect, test } from 'vitest';
import { CITY_A, Harness, newAddress } from './harness.ts';

let h: Harness;
beforeAll(async () => (h = await Harness.create()));
afterAll(() => h.close());

const call = (path: string, headers: Record<string, string> = {}, method = 'GET') =>
  fetch(h.url + path, { method, headers });

test('ROLE-02: nothing except health answers without a service credential', async () => {
  expect((await call('/health/ready')).status).toBe(200);
  for (const path of ['/api/v1/auth/providers', '/api/v1/me', '/api/v1/staff/me']) {
    expect((await call(path)).status, path).toBe(401);
    expect((await call(path, { 'x-msrp-service-token': 'guess' })).status, path).toBe(401);
  }
});

test('ROLE-02: each caller can use only its own internal endpoints', async () => {
  await h.browser().post('/auth/register', {
    email: newAddress(),
    password: 'Sunny-Harbor-2026',
    locale: 'uk',
  });
  const [row] = await h.rows<{ id: string }>('SELECT id FROM email_request LIMIT 1');
  const path = `/internal/email-requests/${row?.id}`;
  const as = (token: string) => ({ 'x-msrp-service-token': token });
  expect((await call(path, as(h.tokens.gateway))).status).toBe(401);
  expect((await call(path, as(h.tokens.notification))).status).toBe(200);
  const introspect = '/internal/sessions/introspect';
  expect((await call(introspect, as(h.tokens.notification), 'POST')).status).toBe(401);
});

test('ROLE-02 PRV-02: resident and staff sessions do not open each other', async () => {
  const resident = h.browser();
  await resident.post('/auth/login', { email: await h.resident(), password: 'Sunny-Harbor-2026' });
  const staff = await h.signedIn(await h.staff('PLATFORM_ADMIN'));
  const residentToken = resident.cookies.get('__Host-msrp_resident') ?? '';
  const staffToken = staff.cookies.get('__Host-msrp_staff') ?? '';
  resident.cookies.set('__Host-msrp_staff', residentToken);
  staff.cookies.set('__Host-msrp_resident', staffToken);
  await resident.get('/staff/me', 401);
  await staff.get('/me', 401);
});

test('STF-01: units are listed page by page', async () => {
  const seen: unknown[] = [];
  let cursor: string | null = null;
  do {
    const query: string = cursor ? `&cursor=${cursor}` : '';
    const page = await h.browser().get(`/cities/${CITY_A.city.id}/units?limit=3${query}`, 200);
    const body = page.body as unknown as { items: unknown[]; nextCursor: string | null };
    seen.push(...body.items);
    cursor = body.nextCursor;
  } while (cursor);
  expect(seen).toEqual(CITY_A.units);
});

test('AC-77 NOT-08 DF-25: emails follow the language chosen in the interface', async () => {
  const email = await h.resident();
  const resident = h.browser();
  await resident.post('/auth/login', { email, password: 'Sunny-Harbor-2026' }, 200);
  await resident.call('PATCH', '/me', { locale: 'en' }, 200);
  await h.browser().post('/auth/password/forgot', { email }, 202);
  expect((await h.lastNotice())?.notice).toMatchObject({ recipient: email, locale: 'en' });
  const person = await h.staff('CONTROLLER');
  const staff = await h.signedIn(person);
  await staff.call('PATCH', '/staff/me', { locale: 'en' }, 200);
  await h.browser().post('/staff/auth/password/forgot', { email: person.email }, 202);
  expect((await h.lastNotice())?.notice).toMatchObject({ recipient: person.email, locale: 'en' });
});
