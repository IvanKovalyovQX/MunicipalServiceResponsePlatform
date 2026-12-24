import { request as httpRequest } from 'node:http';
import { expect, test } from '@playwright/test';
import { PORTS, stackEnv } from '../stack/env.ts';
import { CITY_A } from './fixtures/people.ts';
import { MATRIX } from './permissions/matrix.ts';

/** Moved from identity-service to catalog-service. Exact paths, so no other check is lost. */
const CATALOG_PATHS = ['/cities/{cityId}/units', '/cities/{cityId}/categories'];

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
  const operations = MATRIX.filter(
    ({ path }) => !/districts|^\/cities$|^\/objects/.test(path) && !CATALOG_PATHS.includes(path),
  );
  expect(operations.length).toBeGreaterThan(25);
  for (const { method, path } of operations) {
    const target = `/api/v1${path.replace(/\{\w+\}/, CITY_A)}`;
    for (const headers of [{}, INVENTED]) {
      const status = await send(PORTS.identity, method, target, headers);
      expect(status, `${method} ${path}`).toBe(401);
    }
  }
});

test('stage1-catalog AC-NFR-02: catalog-service answers nobody but its two callers', async () => {
  const { CATALOG_GATEWAY_TOKEN, CATALOG_IDENTITY_TOKEN } = stackEnv();
  const open = CATALOG_PATHS.map((path) => `/api/v1${path.replace('{cityId}', CITY_A)}`);
  const as = (token: string) => ({ ...INVENTED, 'x-msrp-service-token': token });
  const forged = { 'x-msrp-assertion': INVENTED['x-msrp-assertion'] };
  for (const [path, own, other] of [
    ...open.map((path) => [path, CATALOG_GATEWAY_TOKEN, CATALOG_IDENTITY_TOKEN] as const),
    [`/internal/cities/${CITY_A}/units`, CATALOG_IDENTITY_TOKEN, CATALOG_GATEWAY_TOKEN] as const,
  ]) {
    for (const headers of [{}, forged, INVENTED, as(other)]) {
      expect(await send(PORTS.catalog, 'GET', path, headers), path).toBe(401);
    }
    expect(await send(PORTS.catalog, 'GET', path, as(own)), path).toBe(200);
  }
});

test('stage1-catalog AC-NFR-02: identity-service has no unit list left', async () => {
  const headers = { 'x-msrp-service-token': process.env.IDENTITY_GATEWAY_TOKEN };
  const providers = '/api/v1/auth/providers';
  expect(await send(PORTS.identity, 'GET', providers, headers)).toBe(200);
  for (const path of CATALOG_PATHS) {
    const target = `/api/v1${path.replace('{cityId}', CITY_A)}`;
    expect(await send(PORTS.identity, 'GET', target, headers)).toBe(404);
  }
});

test('AC-NFR-08 ROLE-02: internal addresses are closed', async () => {
  const internal = [
    ['POST', '/internal/sessions/introspect'],
    ['GET', `/internal/email-requests/${CITY_A}`],
    ['GET', `/internal/access-requests/${CITY_A}/notice`],
    ['GET', `/internal/cities/${CITY_A}/units`, PORTS.catalog],
  ] as const;
  for (const [method, path, port = PORTS.identity] of internal) {
    for (const headers of [{}, INVENTED]) {
      expect(await send(port, method, path, headers)).toBe(401);
    }
    const variants = [
      path,
      `/api/v1${path}`,
      `/api/v1/..%2f..${path}`,
      `/api/v1/%2e%2e/%2e%2e${path}`,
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
