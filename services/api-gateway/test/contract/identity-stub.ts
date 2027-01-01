import type { AccessRequest, Me, StaffAccount, StaffMe, StaffUnit } from '@msrp/contracts';
import type { IdentityOptions } from '../../src/identity.controller.ts';
import type { ForwardRequest, UpstreamResponse } from '../../src/upstream.ts';

const ID = '5b0c4c1e-3f8e-4a53-8a55-2f0d9d0a7e11';
const city = {
  ...{ id: '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01', name: { uk: 'Київ', en: 'Kyiv' } },
  ...{ enabled: true, timezone: 'Europe/Kyiv' },
};
const unit: StaffUnit = {
  state: 'ACTIVE',
  id: '0d6f2f3e-52c5-5c0a-9d55-3f5a5b7a1c01',
  districtId: 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11',
  name: { uk: 'Електрослужба', en: 'Electrical service' },
};
const person = {
  id: ID,
  name: 'Petro Koval',
  email: 'petro@example.test',
  role: 'EXECUTOR' as const,
  city,
  units: [unit],
};
const createdAt = '2026-03-02T21:30:00.000Z';
const me: Me = { id: ID, email: 'olena@example.test', emailConfirmed: true, locale: 'uk' };
const session = { idleSeconds: 1800, endsInSeconds: 43_200, warningSeconds: 300 };
const staffMe: StaffMe = { ...person, locale: 'uk', session };
const account: StaffAccount = { ...person, status: 'ACTIVE', twoFactorEnabled: true, createdAt };
const request: AccessRequest = { ...person, locale: 'uk', status: 'PENDING', createdAt };
const page = (item: object) => ({ items: [item], nextCursor: null });

const reply = (status: number, body?: object): UpstreamResponse => ({
  status,
  contentType: status < 400 ? 'application/json' : 'application/problem+json',
  body: body ? JSON.stringify(body) : '',
});
const problem = (status: number, code: string, extra: object = {}) =>
  reply(status, { type: 'about:blank', title: code, status, code, ...extra });

/** Answers that depend on the provider state of the contract. */
const REFUSALS: Record<string, UpstreamResponse> = {
  'the password is common': problem(422, 'PASSWORD_REJECTED', {
    errors: [{ field: 'password', reason: 'COMMON_PASSWORD' }],
  }),
  'a confirmation link has been used': problem(400, 'TOKEN_INVALID'),
  'the password is wrong': problem(401, 'INVALID_CREDENTIALS'),
  'sign-in attempts are used up': {
    ...problem(429, 'RATE_LIMITED'),
    headers: { 'retry-after': '900' },
  },
  'the resident signed in long ago': problem(403, 'REAUTH_REQUIRED'),
  'the second step has expired': problem(400, 'TOKEN_INVALID'),
  'an approver is signed in and the request is decided': problem(409, 'CONFLICT'),
};

const ANSWERS: Record<string, UpstreamResponse> = {
  'GET /auth/providers': reply(200, { google: true, diia: false }),
  'POST /auth/register': reply(202),
  'POST /auth/email/confirm': reply(200, { returnTo: '/cities/a' }),
  'POST /auth/email/resend': reply(202),
  'POST /auth/password/forgot': reply(202),
  'POST /auth/password/reset': reply(204),
  'POST /auth/login': reply(200, me),
  'POST /auth/logout': reply(204),
  'GET /me': reply(200, me),
  'PATCH /me': reply(200, me),
  'DELETE /me': reply(204),
  'POST /staff/access-requests': reply(202),
  'GET /staff/access-requests': reply(200, page(request)),
  [`POST /staff/access-requests/${ID}/decision`]: reply(200, request),
  'POST /staff/auth/2fa/setup': reply(200, {
    secret: 'JBSWY3DPEHPK3PXP',
    otpauthUri: 'otpauth://totp/MSRP:a?secret=JBSWY3DPEHPK3PXP',
  }),
  'POST /staff/auth/2fa/confirm': reply(200, { codes: ['K7MQ-2X3P-AAAA-BBBB'] }),
  'POST /staff/auth/2fa/recovery-codes/acknowledge': reply(200, staffMe),
  'POST /staff/auth/2fa': reply(200, staffMe),
  'POST /staff/auth/logout': reply(204),
  'POST /staff/auth/password/forgot': reply(202),
  'POST /staff/auth/password/reset': reply(204),
  'GET /staff/me': reply(200, staffMe),
  'PATCH /staff/me': reply(200, staffMe),
  'GET /staff/accounts': reply(200, page(account)),
  [`POST /staff/accounts/${ID}/block`]: reply(200, account),
  [`POST /staff/accounts/${ID}/unblock`]: reply(200, account),
  [`PUT /staff/accounts/${ID}/role`]: reply(200, account),
  [`POST /staff/accounts/${ID}/2fa-reset`]: reply(200, account),
};

/** identity-service as its own contract describes it. The gateway in front of it is real. */
export function createIdentityStub() {
  let state = '';
  const send = ({ method, path, body }: ForwardRequest): Promise<UpstreamResponse> => {
    if (path === '/internal/sessions/introspect') {
      const { token } = JSON.parse(body ?? '') as { token: string };
      const isKnown = token === 'resident-session' || token === 'staff-session';
      return Promise.resolve(isKnown ? reply(200, { assertion: 'signed' }) : reply(401));
    }
    const operation = `${method} ${path.replace('/api/v1', '')}`;
    if (operation === 'POST /staff/auth/login') {
      const next = state === 'the staff member has no 2FA' ? 'SETUP' : 'VERIFY';
      return Promise.resolve(reply(200, { next }));
    }
    return Promise.resolve(REFUSALS[state] ?? ANSWERS[operation] ?? problem(404, 'NOT_FOUND'));
  };
  const options: IdentityOptions = {
    upstream: { send, get: (request) => send({ ...request, method: 'GET' }) },
    serviceToken: 'contract',
    allowedOrigins: ['http://localhost:5173', 'http://localhost:5174', 'http://localhost:5175'],
    trustedProxyHops: 0,
  };
  const setState = (name: string) => () => {
    state = name;
    return Promise.resolve();
  };
  return { options, setState };
}
