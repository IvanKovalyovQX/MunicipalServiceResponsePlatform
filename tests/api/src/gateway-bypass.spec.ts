import { request as httpRequest } from 'node:http';
import { expect, test } from '@playwright/test';
import { PORTS } from '../stack/env.ts';
import { CITY_A } from './fixtures/people.ts';
import { MATRIX } from './permissions/matrix.ts';

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
/** What an attacker could invent: an unsigned token, a guessed credential, plain role headers. */
const INVENTED = {
  origin: `http://localhost:${PORTS.servicePortal}`,
  'x-msrp-csrf': '1',
  'content-type': 'application/json',
  'x-msrp-service-token': 'guess',
  'x-msrp-assertion': [
    encode({ alg: 'none', typ: 'JWT' }),
    encode({ sub: CITY_A, type: 'STAFF', role: 'PLATFORM_ADMIN', iat: now, exp: now + 60 }),
    '',
  ].join('.'),
  'x-user-id': CITY_A,
  'x-user-role': 'PLATFORM_ADMIN',
  authorization: 'Bearer invented',
};

/** Sends the path exactly as written. `fetch` would tidy it up first. */
const send = (port: number, method: string, path: string, headers = {}) =>
  new Promise<number>((resolve, reject) => {
    const body = method === 'GET' ? '' : '{}';
    const framed = { ...headers, 'content-length': body.length };
    const req = httpRequest({ host: 'localhost', port, method, path, headers: framed }, (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on('error', reject);
    req.end(body);
  });

test('AC-NFR-08 ROLE-02: invented identities open nothing at the gateway', async () => {
  const isPublic = (rows: object) =>
    Object.values(rows).some((row: { guest: unknown }) => row.guest === 'ok');
  const operations = MATRIX.filter(({ rows }) => !isPublic(rows));
  expect(operations.length).toBeGreaterThan(15);
  for (const { method, path } of operations) {
    const status = await send(
      PORTS.gateway,
      method,
      `/api/v1${path.replace(/\{\w+\}/, CITY_A)}`,
      INVENTED,
    );
    expect([400, 401], `${method} ${path}`).toContain(status);
  }
});

test('AC-NFR-08 ROLE-02: identity-service answers nobody but the gateway', async () => {
  for (const { method, path } of MATRIX.filter(
    (operation) => !/districts|^\/cities$|^\/objects/.test(operation.path),
  )) {
    const target = `/api/v1${path.replace(/\{\w+\}/, CITY_A)}`;
    for (const headers of [{}, INVENTED]) {
      const status = await send(PORTS.identity, method, target, headers);
      expect(status, `${method} ${path}`).toBe(401);
    }
  }
});

test('AC-NFR-08 ROLE-02: internal addresses are closed', async () => {
  const internal = [
    ['POST', '/internal/sessions/introspect'],
    ['GET', `/internal/email-requests/${CITY_A}`],
    ['GET', `/internal/access-requests/${CITY_A}/notice`],
  ] as const;
  for (const [method, path] of internal) {
    for (const headers of [{}, INVENTED]) {
      expect(await send(PORTS.identity, method, path, headers)).toBe(401);
    }
    const variants = [
      path,
      `/api/v1${path}`,
      `/api/v1/..%2f..${path}`,
      `/api/v1/../..${path}`,
      `/${path}`,
      path.replace('internal', '%69nternal'),
      `/api/v1/cities/..%2f..%2f..${path.replaceAll('/', '%2f')}/units`,
    ];
    for (const variant of variants) {
      const status = await send(PORTS.gateway, method, variant, INVENTED);
      expect([400, 403, 404], `${method} ${variant}`).toContain(status);
    }
  }
  expect(await send(PORTS.notification, 'GET', '/internal/deliveries', INVENTED)).toBe(404);
});
