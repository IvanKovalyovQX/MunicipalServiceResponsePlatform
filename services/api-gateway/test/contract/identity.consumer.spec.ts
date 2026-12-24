import { fileURLToPath } from 'node:url';
import { ASSERTION_HEADER, SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { SessionGate } from '../../src/session.ts';
import { HttpUpstream } from '../../src/upstream.ts';

const { boolean, regex, string, uuid } = MatchersV3;
const correlationId = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
const TOKEN = 'contract-example';
const EMAIL = 'olena@example.test';
const pact = new PactV3({
  consumer: 'api-gateway',
  provider: 'identity-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
const json = { 'Content-Type': 'application/json' };
// The provider test replaces the example credentials with real ones.
const credential = { [SERVICE_TOKEN_HEADER]: string(TOKEN) };
const introspection = (token: string) => ({
  method: 'POST',
  path: '/internal/sessions/introspect',
  headers: { ...credential, ...json },
  body: { token, accountType: 'RESIDENT', audience: 'identity-service' },
});
const gate = (url: string, token: string) =>
  new SessionGate(new HttpUpstream(url), TOKEN).assertionFor(
    'resident',
    `__Host-msrp_resident=${token}`,
    'identity-service',
    correlationId,
  );

test('ROLE-02: exchanges a session for an assertion', async () => {
  pact
    .given('a resident session exists')
    .uponReceiving('a session check')
    .withRequest(introspection('contract-session'))
    .willRespondWith({ status: 200, headers: json, body: { assertion: string('a.b.c') } });
  await pact.executeTest(async ({ url }) => {
    expect(await gate(url, 'contract-session')).toBe('a.b.c');
  });
});

test('ROLE-02: an unknown session is refused', async () => {
  pact
    .given('the session does not exist')
    .uponReceiving('a check of an unknown session')
    .withRequest(introspection('unknown'))
    .willRespondWith({ status: 401 });
  await pact.executeTest(async ({ url }) => {
    await expect(gate(url, 'unknown')).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });
});

const me = {
  id: uuid('a3f1c2d4-0000-4000-8000-000000000001'),
  email: string(EMAIL),
  emailConfirmed: boolean(true),
  locale: regex('^(uk|en)$', 'uk'),
};

test('AUTH-01: passes on a sign-in with its cookie', async () => {
  const body = { email: EMAIL, password: 'Sunny-Harbor-2026' };
  pact
    .given('the resident exists')
    .uponReceiving('a sign-in')
    .withRequest({
      method: 'POST',
      path: '/api/v1/auth/login',
      headers: { ...credential, ...json },
      body,
    })
    .willRespondWith({
      status: 200,
      headers: {
        ...json,
        'Set-Cookie': regex(
          '^__Host-msrp_resident=.+HttpOnly; Secure; SameSite=Lax$',
          '__Host-msrp_resident=token; Max-Age=60; Path=/; HttpOnly; Secure; SameSite=Lax',
        ),
      },
      body: me,
    });
  await pact.executeTest(async ({ url }) => {
    const res = await new HttpUpstream(url).send({
      method: 'POST',
      path: '/api/v1/auth/login',
      query: '',
      correlationId,
      headers: { [SERVICE_TOKEN_HEADER]: TOKEN, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    expect(res.status).toBe(200);
    expect(res.setCookie).toHaveLength(1);
  });
});

test('ROLE-02: sends the assertion with a protected request', async () => {
  pact
    .given('a resident session exists')
    .uponReceiving('a request for the resident')
    .withRequest({
      method: 'GET',
      path: '/api/v1/me',
      headers: { ...credential, [ASSERTION_HEADER]: string('a.b.c') },
    })
    .willRespondWith({ status: 200, headers: json, body: me });
  await pact.executeTest(async ({ url }) => {
    const res = await new HttpUpstream(url).send({
      method: 'GET',
      path: '/api/v1/me',
      query: '',
      correlationId,
      headers: { [SERVICE_TOKEN_HEADER]: TOKEN, [ASSERTION_HEADER]: 'a.b.c' },
    });
    expect(res.status).toBe(200);
  });
});
