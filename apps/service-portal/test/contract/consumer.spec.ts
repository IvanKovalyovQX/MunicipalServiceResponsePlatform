import { fileURLToPath } from 'node:url';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { PortalApi } from '../../src/api.ts';
import { actAsBrowser } from './browser.ts';

const { boolean, datetime, eachLike, integer, regex, string, uuid } = MatchersV3;
const ORIGIN = 'http://localhost:5174';
const SESSION = '__Host-msrp_staff=staff-session';
const CHALLENGE = '__Host-msrp_staff_challenge=staff-challenge';
const EMAIL = 'petro@example.test';
const PASSWORD = 'Quiet-Meadow-2026';
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const UNIT = '0d6f2f3e-52c5-5c0a-9d55-3f5a5b7a1c01';
const ID = '5b0c4c1e-3f8e-4a53-8a55-2f0d9d0a7e11';

const browser = actAsBrowser(ORIGIN);
const pact = new PactV3({
  consumer: 'service-portal',
  provider: 'api-gateway',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});

const json = { 'Content-Type': 'application/json' };
const unsafe = { Origin: ORIGIN, 'x-msrp-csrf': '1' };
const jsonBody = { ...unsafe, 'Content-Type': 'application/json' };
const problem = (status: number, code: string) => ({
  status,
  headers: { 'Content-Type': 'application/problem+json' },
  body: { code },
});

const name = { uk: string('Назва'), en: string('Name') };
const role = regex('^(EXECUTOR|CONTROLLER|PORTAL_ADMIN|PLATFORM_ADMIN)$', 'EXECUTOR');
const person = {
  id: uuid(ID),
  name: string('Petro Koval'),
  email: string(EMAIL),
  role,
  city: { id: uuid(CITY), name, enabled: boolean(true), timezone: string('Europe/Kyiv') },
  units: eachLike({
    id: uuid(UNIT),
    state: regex('^(ACTIVE|INACTIVE|UNCHECKED)$', 'ACTIVE'),
    name,
  }),
};
const session = {
  idleSeconds: integer(1800),
  endsInSeconds: integer(43_200),
  warningSeconds: integer(300),
};
const me = { ...person, locale: regex('^(uk|en)$', 'uk'), session };
const account = {
  ...person,
  status: regex('^(ACTIVE|BLOCKED)$', 'ACTIVE'),
  twoFactorEnabled: boolean(true),
};
const request = {
  ...person,
  createdAt: datetime("yyyy-MM-dd'T'HH:mm:ss.SSSX", '2026-03-02T21:30:00.000Z'),
};
const page = (item: object) => ({
  status: 200,
  headers: json,
  body: { items: eachLike(item), nextCursor: null },
});

test('AC-31: lists cities for the access form', async () => {
  pact
    .given('a published city exists')
    .uponReceiving('a request for cities from the portal')
    .withRequest({ method: 'GET', path: '/api/v1/cities' })
    .willRespondWith(page({ id: uuid(CITY), name, timezone: string('Europe/Kyiv') }));
  await pact.executeTest(async ({ url }) => {
    expect(await new PortalApi(url).listCities()).toMatchObject([{ id: CITY }]);
  });
});

test('AC-31: lists the units of a city', async () => {
  pact
    .given('a published city exists')
    .uponReceiving('a request for units')
    .withRequest({ method: 'GET', path: `/api/v1/cities/${CITY}/units` })
    .willRespondWith(page({ id: uuid(UNIT), name }));
  await pact.executeTest(async ({ url }) => {
    expect(await new PortalApi(url).listUnits(CITY)).toMatchObject([{ id: UNIT }]);
  });
});

test('AC-31: requests access', async () => {
  const body = {
    name: 'Petro Koval',
    email: EMAIL,
    cityId: CITY,
    role: 'EXECUTOR' as const,
    unitIds: [UNIT],
    locale: 'uk' as const,
  };
  pact
    .given('any address')
    .uponReceiving('an access request')
    .withRequest({ method: 'POST', path: '/api/v1/staff/access-requests', headers: jsonBody, body })
    .willRespondWith({ status: 202 });
  await pact.executeTest(({ url }) => new PortalApi(url).requestAccess(body));
});

test.each(['SETUP', 'VERIFY'] as const)('AC-41: password step leads to %s', async (next) => {
  const body = { email: EMAIL, password: PASSWORD };
  pact
    .given(next === 'SETUP' ? 'the staff member has no 2FA' : 'the staff member has 2FA')
    .uponReceiving(`a staff sign-in that leads to ${next}`)
    .withRequest({ method: 'POST', path: '/api/v1/staff/auth/login', headers: jsonBody, body })
    .willRespondWith({ status: 200, headers: json, body: { next } });
  await pact.executeTest(async ({ url }) => {
    expect(await new PortalApi(url).signIn(EMAIL, PASSWORD)).toEqual({ next });
  });
});

test('AC-44: gets a key', async () => {
  browser.cookie = CHALLENGE;
  pact
    .given('2FA setup is open')
    .uponReceiving('a request for a 2FA key')
    .withRequest({
      method: 'POST',
      path: '/api/v1/staff/auth/2fa/setup',
      headers: { ...unsafe, Cookie: CHALLENGE },
    })
    .willRespondWith({
      status: 200,
      headers: json,
      body: {
        secret: regex('^[A-Z2-7]+$', 'JBSWY3DPEHPK3PXP'),
        otpauthUri: regex('^otpauth://totp/.+', 'otpauth://totp/MSRP:a?secret=JBSWY3DPEHPK3PXP'),
      },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await new PortalApi(url).setUpTwoFactor()).toMatchObject({ secret: 'JBSWY3DPEHPK3PXP' });
  });
});

const challengeBody = { ...jsonBody, Cookie: CHALLENGE };

test('AC-44: confirms the key and gets recovery codes', async () => {
  browser.cookie = CHALLENGE;
  pact
    .given('2FA setup is open')
    .uponReceiving('the first code')
    .withRequest({
      method: 'POST',
      path: '/api/v1/staff/auth/2fa/confirm',
      headers: challengeBody,
      body: { code: '123456' },
    })
    .willRespondWith({ status: 200, headers: json, body: { codes: eachLike('k7mq-1x2p') } });
  await pact.executeTest(async ({ url }) => {
    expect(await new PortalApi(url).confirmTwoFactor('123456')).toEqual({ codes: ['k7mq-1x2p'] });
  });
});

test('AC-44: enters the portal after saving the codes', async () => {
  browser.cookie = CHALLENGE;
  pact
    .given('the first 2FA code was accepted')
    .uponReceiving('a confirmation that the codes are saved')
    .withRequest({
      method: 'POST',
      path: '/api/v1/staff/auth/2fa/recovery-codes/acknowledge',
      headers: { ...unsafe, Cookie: CHALLENGE },
    })
    .willRespondWith({ status: 200, headers: json, body: me });
  await pact.executeTest(async ({ url }) => {
    expect(await new PortalApi(url).acknowledgeCodes()).toMatchObject({ email: EMAIL });
  });
});

const factors = [
  ['a code', { code: '123456' }],
  ['a recovery code', { recoveryCode: 'k7mq-1x2p' }],
] as const;
test.each(factors)('AC-46, AC-48: signs in with %s', async (kind, body) => {
  browser.cookie = CHALLENGE;
  pact
    .given('the second step is open')
    .uponReceiving(`a second step with ${kind}`)
    .withRequest({
      method: 'POST',
      path: '/api/v1/staff/auth/2fa',
      headers: challengeBody,
      body,
    })
    .willRespondWith({ status: 200, headers: json, body: me });
  await pact.executeTest(async ({ url }) => {
    expect(await new PortalApi(url).verifyTwoFactor(body)).toMatchObject({ email: EMAIL });
  });
});

test('AC-50: learns that the second step is over', async () => {
  browser.cookie = CHALLENGE;
  pact
    .given('the second step has expired')
    .uponReceiving('a code that comes too late')
    .withRequest({
      method: 'POST',
      path: '/api/v1/staff/auth/2fa',
      headers: challengeBody,
      body: { code: '123456' },
    })
    .willRespondWith(problem(400, 'TOKEN_INVALID'));
  await pact.executeTest(async ({ url }) => {
    await expect(new PortalApi(url).verifyTwoFactor({ code: '123456' })).rejects.toMatchObject({
      code: 'TOKEN_INVALID',
    });
  });
});

test('AC-42: requests a staff password link', async () => {
  pact
    .given('any address')
    .uponReceiving('a request for a staff password link')
    .withRequest({
      method: 'POST',
      path: '/api/v1/staff/auth/password/forgot',
      headers: jsonBody,
      body: { email: EMAIL },
    })
    .willRespondWith({ status: 202 });
  await pact.executeTest(({ url }) => new PortalApi(url).forgotPassword(EMAIL));
});

test('AC-41: sets a staff password', async () => {
  pact
    .given('a staff password link is valid')
    .uponReceiving('a staff password')
    .withRequest({
      method: 'POST',
      path: '/api/v1/staff/auth/password/reset',
      headers: jsonBody,
      body: { token: 'link-token', password: PASSWORD },
    })
    .willRespondWith({ status: 204 });
  await pact.executeTest(({ url }) => new PortalApi(url).setPassword('link-token', PASSWORD));
});

test('AC-46: reads the signed-in staff member', async () => {
  browser.cookie = SESSION;
  pact
    .given('the staff member is signed in')
    .uponReceiving('a request for the staff member')
    .withRequest({ method: 'GET', path: '/api/v1/staff/me', headers: { Cookie: SESSION } })
    .willRespondWith({ status: 200, headers: json, body: me });
  await pact.executeTest(async ({ url }) => {
    expect(await new PortalApi(url).getMe()).toMatchObject({ role: 'EXECUTOR' });
  });
});

test('stage3-disabled-city AC-02 (contract only) ANL-01 E-02: a platform admin reads every city', async () => {
  browser.cookie = SESSION;
  const city = { id: uuid(CITY), name, timezone: string('Europe/Kyiv') };
  pact
    .given('an admin is signed in')
    .uponReceiving('a request for every city from the staff portal')
    .withRequest({
      ...{ method: 'GET', path: '/api/v1/admin/cities' },
      headers: { Cookie: SESSION },
    })
    .willRespondWith({
      ...{ status: 200, headers: json },
      body: {
        items: eachLike({ ...city, enabled: boolean(true), version: integer(1) }),
        nextCursor: null,
      },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await new PortalApi(url).listAllCities()).toMatchObject([{ id: CITY, enabled: true }]);
  });
});

test('AC-51: is told when the session has ended', async () => {
  let ended = 0;
  pact
    .given('nobody is signed in')
    .uponReceiving('a request for the staff member without a session')
    .withRequest({ method: 'GET', path: '/api/v1/staff/me' })
    .willRespondWith(problem(401, 'UNAUTHENTICATED'));
  await pact.executeTest(async ({ url }) => {
    await expect(new PortalApi(url, () => ended++).getMe()).rejects.toMatchObject({ status: 401 });
  });
  expect(ended).toBe(1);
});

const sessionBody = { ...jsonBody, Cookie: SESSION };

test('AC-77: saves the language', async () => {
  browser.cookie = SESSION;
  pact
    .given('the staff member is signed in')
    .uponReceiving('a staff language change')
    .withRequest({
      method: 'PATCH',
      path: '/api/v1/staff/me',
      headers: sessionBody,
      body: { locale: 'en' },
    })
    .willRespondWith({ status: 200, headers: json, body: me });
  await pact.executeTest(async ({ url }) => {
    expect(await new PortalApi(url).saveLocale('en')).toMatchObject({ email: EMAIL });
  });
});

test('AC-65: signs out', async () => {
  browser.cookie = SESSION;
  pact
    .given('the staff member is signed in')
    .uponReceiving('a staff sign-out')
    .withRequest({
      method: 'POST',
      path: '/api/v1/staff/auth/logout',
      headers: { ...unsafe, Cookie: SESSION },
    })
    .willRespondWith({ status: 204 });
  await pact.executeTest(({ url }) => new PortalApi(url).signOut());
});

test('AC-38: lists pending requests', async () => {
  browser.cookie = SESSION;
  pact
    .given('an approver is signed in and a request is pending')
    .uponReceiving('a request for pending access requests')
    .withRequest({
      method: 'GET',
      path: '/api/v1/staff/access-requests',
      query: { status: 'PENDING' },
      headers: { Cookie: SESSION },
    })
    .willRespondWith(page(request));
  await pact.executeTest(async ({ url }) => {
    expect(await new PortalApi(url).listPendingRequests()).toMatchObject([{ id: ID }]);
  });
});

const decisions = [
  ['approval', { decision: 'APPROVE', role: 'EXECUTOR', cityId: CITY, unitIds: [UNIT] }],
  ['rejection', { decision: 'REJECT', reason: 'Unknown person' }],
] as const;
test.each(decisions)('AC-35, AC-36: sends an %s', async (kind, decision) => {
  browser.cookie = SESSION;
  pact
    .given('an approver is signed in and a request is pending')
    .uponReceiving(`a decision: ${kind}`)
    .withRequest({
      method: 'POST',
      path: `/api/v1/staff/access-requests/${ID}/decision`,
      headers: sessionBody,
      body: decision,
    })
    .willRespondWith({ status: 200, headers: json, body: { id: uuid(ID) } });
  const body = 'unitIds' in decision ? { ...decision, unitIds: [UNIT] } : decision;
  await pact.executeTest(async ({ url }) => {
    expect(await new PortalApi(url).decide(ID, body)).toMatchObject({ id: ID });
  });
});

test('AC-37: learns that a request is already decided', async () => {
  browser.cookie = SESSION;
  pact
    .given('an approver is signed in and the request is decided')
    .uponReceiving('a second decision')
    .withRequest({
      method: 'POST',
      path: `/api/v1/staff/access-requests/${ID}/decision`,
      headers: sessionBody,
      body: { decision: 'REJECT' },
    })
    .willRespondWith(problem(409, 'CONFLICT'));
  await pact.executeTest(async ({ url }) => {
    await expect(new PortalApi(url).decide(ID, { decision: 'REJECT' })).rejects.toMatchObject({
      code: 'CONFLICT',
    });
  });
});

test('AC-59: lists staff', async () => {
  browser.cookie = SESSION;
  pact
    .given('an approver is signed in and staff exist')
    .uponReceiving('a request for staff')
    .withRequest({ method: 'GET', path: '/api/v1/staff/accounts', headers: { Cookie: SESSION } })
    .willRespondWith(page(account));
  await pact.executeTest(async ({ url }) => {
    expect(await new PortalApi(url).listStaff()).toMatchObject([{ status: 'ACTIVE' }]);
  });
});

test.each(['block', 'unblock', '2fa-reset'] as const)('AC-54 to AC-57: %s', async (action) => {
  browser.cookie = SESSION;
  pact
    .given('an approver is signed in and staff exist')
    .uponReceiving(`a staff action: ${action}`)
    .withRequest({
      method: 'POST',
      path: `/api/v1/staff/accounts/${ID}/${action}`,
      headers: { ...unsafe, Cookie: SESSION },
    })
    .willRespondWith({ status: 200, headers: json, body: { id: uuid(ID) } });
  await pact.executeTest(async ({ url }) => {
    expect(await new PortalApi(url).changeAccount(ID, action)).toMatchObject({ id: ID });
  });
});

test('AC-58: changes a role', async () => {
  browser.cookie = SESSION;
  const body = { role: 'CONTROLLER' as const, cityId: CITY };
  pact
    .given('an approver is signed in and staff exist')
    .uponReceiving('a role change')
    .withRequest({
      method: 'PUT',
      path: `/api/v1/staff/accounts/${ID}/role`,
      headers: sessionBody,
      body,
    })
    .willRespondWith({ status: 200, headers: json, body: { id: uuid(ID) } });
  await pact.executeTest(async ({ url }) => {
    expect(await new PortalApi(url).changeRole(ID, body)).toMatchObject({ id: ID });
  });
});
