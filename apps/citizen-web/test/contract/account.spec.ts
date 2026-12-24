import { fileURLToPath } from 'node:url';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { ApiClient } from '../../src/api.ts';
import { actAsBrowser } from './browser.ts';

const { boolean, regex, string, uuid } = MatchersV3;
const ORIGIN = 'http://localhost:5173';
const COOKIE = '__Host-msrp_resident=resident-session';
const EMAIL = 'olena@example.test';
const PASSWORD = 'Sunny-Harbor-2026';

const browser = actAsBrowser(ORIGIN);
const pact = new PactV3({
  consumer: 'citizen-web',
  provider: 'api-gateway',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});

const json = { 'Content-Type': 'application/json' };
const unsafe = { Origin: ORIGIN, 'x-msrp-csrf': '1' };
const jsonBody = { ...unsafe, 'Content-Type': 'application/json' };
const problem = (status: number, code: string, headers: Record<string, string> = {}) => ({
  status,
  headers: { 'Content-Type': 'application/problem+json', ...headers },
  body: { code },
});
const me = {
  id: uuid('a3f1c2d4-0000-4000-8000-000000000001'),
  email: string(EMAIL),
  emailConfirmed: boolean(true),
  locale: regex('^(uk|en)$', 'uk'),
};

test('AC-22: reads the enabled providers', async () => {
  pact
    .given('Google sign-in is enabled')
    .uponReceiving('a request for sign-in providers')
    .withRequest({ method: 'GET', path: '/api/v1/auth/providers' })
    .willRespondWith({ status: 200, headers: json, body: { google: boolean(true) } });
  await pact.executeTest(async ({ url }) => {
    expect(await new ApiClient(url).listProviders()).toMatchObject({ google: true });
  });
});

test('AC-01: registers', async () => {
  const body = { email: EMAIL, password: PASSWORD, locale: 'uk' as const, returnTo: '/cities/a' };
  pact
    .given('the address is not registered')
    .uponReceiving('a registration')
    .withRequest({ method: 'POST', path: '/api/v1/auth/register', headers: jsonBody, body })
    .willRespondWith({ status: 202 });
  await pact.executeTest(({ url }) => new ApiClient(url).register(body));
});

test('AC-02: learns why a password was refused', async () => {
  const body = { email: EMAIL, password: 'passwordpassword', locale: 'uk' as const, returnTo: '/' };
  const errors = [{ field: 'password', reason: 'COMMON_PASSWORD' }];
  const refused = problem(422, 'PASSWORD_REJECTED');
  pact
    .given('the password is common')
    .uponReceiving('a registration with a common password')
    .withRequest({ method: 'POST', path: '/api/v1/auth/register', headers: jsonBody, body })
    .willRespondWith({ ...refused, body: { ...refused.body, errors } });
  await pact.executeTest(async ({ url }) => {
    await expect(new ApiClient(url).register(body)).rejects.toMatchObject({
      code: 'PASSWORD_REJECTED',
      errors,
    });
  });
});

test('AC-03: confirms an address and gets the return path', async () => {
  const body = { token: 'link-token', password: PASSWORD };
  pact
    .given('a confirmation link is valid')
    .uponReceiving('a confirmation')
    .withRequest({ method: 'POST', path: '/api/v1/auth/email/confirm', headers: jsonBody, body })
    .willRespondWith({ status: 200, headers: json, body: { returnTo: string('/cities/a') } });
  await pact.executeTest(async ({ url }) => {
    const result = await new ApiClient(url).confirmEmail(body.token, body.password);
    expect(result).toEqual({ returnTo: '/cities/a' });
  });
});

test('AC-04: learns that a link is no longer valid', async () => {
  const body = { token: 'used-token', password: PASSWORD };
  pact
    .given('a confirmation link has been used')
    .uponReceiving('a confirmation with a used link')
    .withRequest({ method: 'POST', path: '/api/v1/auth/email/confirm', headers: jsonBody, body })
    .willRespondWith(problem(400, 'TOKEN_INVALID'));
  await pact.executeTest(async ({ url }) => {
    await expect(new ApiClient(url).confirmEmail(body.token, PASSWORD)).rejects.toMatchObject({
      code: 'TOKEN_INVALID',
    });
  });
});

const emailRequests = [
  ['a new confirmation link', '/api/v1/auth/email/resend', 'resendConfirmation'],
  ['password recovery', '/api/v1/auth/password/forgot', 'forgotPassword'],
] as const;
test.each(emailRequests)('AC-12: requests %s', async (name, path, method) => {
  pact
    .given('any address')
    .uponReceiving(`a request for ${name}`)
    .withRequest({ method: 'POST', path, headers: jsonBody, body: { email: EMAIL } })
    .willRespondWith({ status: 202 });
  await pact.executeTest(({ url }) => new ApiClient(url)[method](EMAIL));
});

test('AC-13: sets a new password', async () => {
  const body = { token: 'link-token', password: PASSWORD };
  pact
    .given('a recovery link is valid')
    .uponReceiving('a new password')
    .withRequest({ method: 'POST', path: '/api/v1/auth/password/reset', headers: jsonBody, body })
    .willRespondWith({ status: 204 });
  await pact.executeTest(({ url }) => new ApiClient(url).resetPassword(body.token, body.password));
});

const credentials = { email: EMAIL, password: PASSWORD };
const signIn = { method: 'POST', path: '/api/v1/auth/login', headers: jsonBody, body: credentials };

test('AC-06: signs in', async () => {
  pact
    .given('the resident exists')
    .uponReceiving('a sign-in')
    .withRequest(signIn)
    .willRespondWith({ status: 200, headers: json, body: me });
  await pact.executeTest(async ({ url }) => {
    expect(await new ApiClient(url).signIn(EMAIL, PASSWORD)).toMatchObject({ email: EMAIL });
  });
});

test('AC-09: learns that the credentials are wrong', async () => {
  pact
    .given('the password is wrong')
    .uponReceiving('a sign-in with a wrong password')
    .withRequest(signIn)
    .willRespondWith(problem(401, 'INVALID_CREDENTIALS'));
  await pact.executeTest(async ({ url }) => {
    await expect(new ApiClient(url).signIn(EMAIL, PASSWORD)).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
  });
});

test('AC-69: learns how long to wait', async () => {
  const limited = problem(429, 'RATE_LIMITED');
  pact
    .given('sign-in attempts are used up')
    .uponReceiving('one sign-in too many')
    .withRequest(signIn)
    .willRespondWith({
      ...limited,
      headers: { ...limited.headers, 'Retry-After': regex('^[0-9]+$', '900') },
    });
  await pact.executeTest(async ({ url }) => {
    await expect(new ApiClient(url).signIn(EMAIL, PASSWORD)).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      retryAfter: 900,
    });
  });
});

test('AC-06: reads the signed-in resident', async () => {
  browser.cookie = COOKIE;
  pact
    .given('the resident is signed in')
    .uponReceiving('a request for the resident')
    .withRequest({ method: 'GET', path: '/api/v1/me', headers: { Cookie: COOKIE } })
    .willRespondWith({ status: 200, headers: json, body: me });
  await pact.executeTest(async ({ url }) => {
    expect(await new ApiClient(url).getMe()).toMatchObject({ emailConfirmed: true });
  });
});

test('AC-11: treats a missing session as a guest', async () => {
  pact
    .given('nobody is signed in')
    .uponReceiving('a request for the resident without a session')
    .withRequest({ method: 'GET', path: '/api/v1/me' })
    .willRespondWith(problem(401, 'UNAUTHENTICATED'));
  await pact.executeTest(async ({ url }) => {
    expect(await new ApiClient(url).getMe()).toBeNull();
  });
});

test('AC-77: saves the language', async () => {
  browser.cookie = COOKIE;
  pact
    .given('the resident is signed in')
    .uponReceiving('a language change')
    .withRequest({
      method: 'PATCH',
      path: '/api/v1/me',
      headers: { ...jsonBody, Cookie: COOKIE },
      body: { locale: 'en' },
    })
    .willRespondWith({ status: 200, headers: json, body: me });
  await pact.executeTest(async ({ url }) => {
    expect(await new ApiClient(url).saveLocale('en')).toMatchObject({ email: EMAIL });
  });
});

test('AC-11: signs out', async () => {
  browser.cookie = COOKIE;
  pact
    .given('the resident is signed in')
    .uponReceiving('a sign-out')
    .withRequest({
      method: 'POST',
      path: '/api/v1/auth/logout',
      headers: { ...unsafe, Cookie: COOKIE },
    })
    .willRespondWith({ status: 204 });
  await pact.executeTest(({ url }) => new ApiClient(url).signOut());
});

const deletion = { method: 'DELETE', path: '/api/v1/me', headers: { ...unsafe, Cookie: COOKIE } };

test('AC-27: deletes the account', async () => {
  browser.cookie = COOKIE;
  pact
    .given('the resident is signed in')
    .uponReceiving('an account deletion')
    .withRequest(deletion)
    .willRespondWith({ status: 204 });
  await pact.executeTest(({ url }) => new ApiClient(url).deleteAccount());
});

test('AC-29: learns that deletion needs a recent sign-in', async () => {
  browser.cookie = COOKIE;
  pact
    .given('the resident signed in long ago')
    .uponReceiving('an account deletion after a long time')
    .withRequest(deletion)
    .willRespondWith(problem(403, 'REAUTH_REQUIRED'));
  await pact.executeTest(async ({ url }) => {
    await expect(new ApiClient(url).deleteAccount()).rejects.toMatchObject({
      code: 'REAUTH_REQUIRED',
    });
  });
});
