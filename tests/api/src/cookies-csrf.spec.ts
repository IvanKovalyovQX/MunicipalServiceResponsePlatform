import type { APIResponse } from '@playwright/test';
import { url } from '../stack/env.ts';
import {
  activeStaff,
  CITY_A,
  PASSWORD,
  signedInResident,
  STAFF_PASSWORD,
} from './fixtures/people.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';
import { MATRIX } from './permissions/matrix.ts';

const setCookies = (response: APIResponse) =>
  response
    .headersArray()
    .filter(({ name }) => name.toLowerCase() === 'set-cookie')
    .map(({ value }) => value);

test('AC-NFR-06 AUTH-01 STF-04: every cookie is protected', async ({ root }) => {
  const { email } = await signedInResident();
  const person = await activeStaff(root, { role: 'EXECUTOR', cityId: CITY_A });
  const visitor = await Visitor.open();
  const staff = { email: person.email, password: STAFF_PASSWORD };
  const recoveryCode = person.recoveryCodes.pop();
  const cookies = [
    ...setCookies(await visitor.post('/auth/login', { email, password: PASSWORD }, 200)),
    ...setCookies(await visitor.get('/auth/google', 302)),
    ...setCookies(await visitor.post('/staff/auth/login', staff, 200)),
    ...setCookies(await visitor.post('/staff/auth/2fa', { recoveryCode }, 200)),
  ];
  const names = cookies.map((cookie) => cookie.split('=')[0]);
  expect(new Set(names)).toEqual(
    new Set([
      '__Host-msrp_resident',
      '__Host-msrp_oauth',
      '__Host-msrp_staff_challenge',
      '__Host-msrp_staff',
    ]),
  );
  for (const cookie of cookies) {
    const attributes = cookie.split('; ').slice(1);
    expect(attributes).toEqual(
      expect.arrayContaining(['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/']),
    );
    expect(cookie).not.toMatch(/domain=/i);
  }
});

const forgeries: [string, Record<string, string>][] = [
  ['without the header', { 'x-msrp-csrf': '' }],
  ['from another site', { origin: 'https://evil.example' }],
];
for (const { method, path, body } of MATRIX.filter((operation) => operation.method !== 'GET')) {
  test(`AC-NFR-07 ROLE-02: a forged ${method} ${path} is refused`, async () => {
    const visitor = await Visitor.open();
    for (const [name, headers] of forgeries) {
      const target = path.replace(/\{\w+\}/g, CITY_A);
      const response = await visitor.call(method, target, body ?? {}, 403, headers);
      expect(await response.json(), name).toMatchObject({ code: 'CSRF_REJECTED' });
    }
    // A browser context always sends its origin, so this one goes without it.
    const bare = await fetch(`${url('gateway')}/api/v1${path.replace(/\{\w+\}/g, CITY_A)}`, {
      method,
      headers: { 'x-msrp-csrf': '1', 'content-type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    });
    expect([bare.status, await bare.json()]).toMatchObject([403, { code: 'CSRF_REJECTED' }]);
  });
}

test('AC-NFR-07: a forged request with a real session changes nothing', async () => {
  const { visitor } = await signedInResident();
  await visitor.call('DELETE', '/me', undefined, 403, { origin: 'https://evil.example' });
  await visitor.get('/me', 200);
});
