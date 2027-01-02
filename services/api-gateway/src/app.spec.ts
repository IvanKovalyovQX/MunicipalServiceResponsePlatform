import 'reflect-metadata';
import { readFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { ProblemError } from '@msrp/service-kit';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { parse } from 'yaml';
import { ANALYTICS_ROUTES } from './analytics.controller.ts';
import { createGatewayApp } from './app.ts';
import { CATALOG_ADMIN_ROUTES } from './catalog-admin.controller.ts';
import { CATALOG_ROUTES } from './catalog.controller.ts';
import { CITY_ADMIN_ROUTES } from './city-admin.controller.ts';
import { COMPLAINT_ROUTES } from './complaint.controller.ts';
import { IDENTITY_ROUTES } from './identity-routes.ts';
import { MEDIA_ROUTES } from './media.controller.ts';
import type { ForwardRequest, UpstreamResponse } from './upstream.ts';

const ORIGIN = 'http://localhost:5173';
const SAFE = { origin: ORIGIN, 'x-msrp-csrf': '1' };
const RESIDENT = '__Host-msrp_resident=resident-token';
const STAFF = '__Host-msrp_staff=staff-token';
const ok: UpstreamResponse = { status: 200, contentType: 'application/json', body: '{}' };

let app: NestExpressApplication;
let base: string;
type Service = 'geo' | 'identity' | 'catalog' | 'media' | 'complaint' | 'analytics';
let calls: (ForwardRequest & { to: Service })[] = [];
let reply: UpstreamResponse = ok;
let identityDown = false;
let analyticsDown = false;

beforeAll(async () => {
  app = await createGatewayApp(
    {
      get: (request) => {
        calls.push({ ...request, method: 'GET', to: 'geo' });
        return Promise.resolve(ok);
      },
    },
    {
      serviceToken: 'gateway-credential',
      allowedOrigins: [ORIGIN],
      trustedProxyHops: 1,
      upstream: {
        get: () => Promise.reject(new Error('not used')),
        send: (request) => {
          if (identityDown)
            return Promise.reject(new ProblemError(502, 'UPSTREAM_UNAVAILABLE', ''));
          calls.push({ ...request, to: 'identity' });
          if (request.path !== '/internal/sessions/introspect') return Promise.resolve(reply);
          const { token, accountType } = JSON.parse(request.body ?? '') as Record<string, string>;
          const valid = token === (accountType === 'STAFF' ? 'staff-token' : 'resident-token');
          return Promise.resolve(
            valid ? { ...ok, body: '{"assertion":"signed"}' } : { ...ok, status: 401 },
          );
        },
      },
    },
    {
      serviceToken: 'catalog-credential',
      upstream: {
        get: (request) => {
          calls.push({ ...request, method: 'GET', to: 'catalog' });
          return Promise.resolve(ok);
        },
        send: (request) => {
          calls.push({ ...request, to: 'catalog' });
          return Promise.resolve(reply);
        },
      },
    },
    {
      serviceToken: 'media-credential',
      upstream: {
        get: () => Promise.reject(new Error('not used')),
        send: (request) => {
          calls.push({ ...request, to: 'media' });
          return Promise.resolve(reply);
        },
      },
    },
    {
      serviceToken: 'complaint-credential',
      upstream: {
        get: () => Promise.reject(new Error('not used')),
        send: (request) => {
          calls.push({ ...request, to: 'complaint' });
          return Promise.resolve(reply);
        },
      },
    },
    {
      serviceToken: 'analytics-credential',
      upstream: {
        get: () => Promise.reject(new Error('not used')),
        send: (request) => {
          calls.push({ ...request, to: 'analytics' });
          return analyticsDown
            ? Promise.reject(new ProblemError(502, 'UPSTREAM_UNAVAILABLE', ''))
            : Promise.resolve(reply);
        },
      },
    },
    {
      serviceToken: 'geo-credential',
      upstream: {
        get: () => Promise.reject(new Error('not used')),
        send: (request) => {
          calls.push({ ...request, to: 'geo' });
          return Promise.resolve(reply);
        },
      },
    },
  );
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
});
afterAll(() => app.close());
beforeEach(() => {
  calls = [];
  reply = ok;
  identityDown = false;
  analyticsDown = false;
});

const call = (method: string, path: string, headers: Record<string, string> = {}, body?: string) =>
  fetch(`${base}/api/v1${path}`, { method, headers, body, redirect: 'manual' });
const code = async (res: Response) => ((await res.json()) as { code: string }).code;

interface Operation {
  readonly security?: Record<string, unknown>[];
}
const document = parse(
  readFileSync(fileURLToPath(import.meta.resolve('@msrp/contracts/openapi.yaml')), 'utf8'),
) as { paths: Record<string, Record<string, Operation>> };
const operations = Object.entries(document.paths).flatMap(([path, methods]) =>
  Object.entries(methods).map(([method, { security }]) => ({
    route: `${method.toUpperCase()} ${path.replaceAll(/\{(\w+)\}/g, ':$1')}`,
    method: method.toUpperCase(),
    path: path.replaceAll(/\{\w+\}/g, '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01'),
    scheme: security?.[0] ? Object.keys(security[0])[0] : 'none',
  })),
);

const OBJECT = '5d1f3f0e-3c7a-4a52-9c1e-2f6b8d7a9e01';
test.each([
  '/objects/search?cityId=a&q=%D1%86%D0%B5%D0%BD',
  `/objects/${OBJECT}`,
  `/objects/${OBJECT}/segments`,
  `/objects/${OBJECT}/nearby`,
])('MAP-04, MAP-06: %s is forwarded as it is', async (path) => {
  expect((await fetch(`${base}/api/v1${path}`)).status).toBe(200);
  expect(calls.map((call) => call.to + call.path + call.query)).toEqual([`geo/api/v1${path}`]);
});

test.each([
  '/objects',
  `/objects/${OBJECT}/complaints/more`,
  `/objects/${OBJECT}/nearby/more`,
  '/map-releases',
])('MAP-04: %s is not public', async (path) => {
  expect((await fetch(`${base}/api/v1${path}`)).status).toBe(404);
  expect(calls).toEqual([]);
});

test('MAP-04: an encoded path cannot leave the route', async () => {
  await fetch(`${base}/api/v1/objects/..%2f..%2fhealth`);
  for (const { path } of calls) expect(path).toBe('/api/v1/objects/..%2f..%2fhealth');
});

test('the contract is not empty', () => expect(operations.length).toBeGreaterThan(30));

test.each(operations)('AC-62 ROLE-02: $route is served as documented', async (operation) => {
  const { method, path, scheme, route } = operation;
  const isSession = scheme === 'residentSession' || scheme === 'staffSession';
  const guest = await call(method, path, SAFE);
  expect(guest.status).toBe(isSession ? 401 : 200);
  calls = [];
  await call(method, path, { ...SAFE, cookie: `${RESIDENT}; ${STAFF}` });
  const isCatalog =
    CATALOG_ADMIN_ROUTES.includes(route) ||
    CATALOG_ROUTES.some((known) => route === `GET /${known}`);
  const isAnalytics = ANALYTICS_ROUTES.includes(route) ? 'analytics' : 'geo';
  const isKnown = route in IDENTITY_ROUTES ? 'identity' : isAnalytics;
  const isComplaint = route in COMPLAINT_ROUTES ? 'complaint' : isKnown;
  const target = isCatalog ? 'catalog' : route in MEDIA_ROUTES ? 'media' : isComplaint;
  expect(calls.at(-1)).toMatchObject({ method, path: `/api/v1${path}`, to: target });
  expect(calls).toHaveLength(isSession ? 2 : 1);
});

test('no route is served without being documented', () => {
  const documented = operations.map(({ route }) => route);
  const served = [
    ...Object.keys(IDENTITY_ROUTES),
    ...Object.keys(MEDIA_ROUTES),
    ...Object.keys(COMPLAINT_ROUTES),
    ...CATALOG_ROUTES.map((path) => `GET /${path}`),
    ...CATALOG_ADMIN_ROUTES,
    ...ANALYTICS_ROUTES,
    ...CITY_ADMIN_ROUTES,
  ];
  expect(served.filter((route) => !documented.includes(route))).toEqual([]);
});

test('AC-65 ROLE-04: a session works only on its own side', async () => {
  expect((await call('GET', '/me', { cookie: STAFF })).status).toBe(401);
  expect((await call('GET', '/staff/me', { cookie: RESIDENT })).status).toBe(401);
  // The right name with the token of the other side.
  const swapped = await call('GET', '/me', { cookie: '__Host-msrp_resident=staff-token' });
  expect(swapped.status).toBe(401);
});

test('AC-43 STF-04: a challenge cookie is not a session', async () => {
  const res = await call('GET', '/staff/me', { cookie: '__Host-msrp_staff_challenge=staff-token' });
  expect(await code(res)).toBe('UNAUTHENTICATED');
});

const unsafe = operations.filter(({ method }) => method !== 'GET');
test.each(unsafe)('AC-NFR-07: $route refuses requests of other sites', async ({ method, path }) => {
  const cookie = `${RESIDENT}; ${STAFF}`;
  for (const headers of [
    { cookie, origin: ORIGIN },
    { cookie, 'x-msrp-csrf': '1' },
    { cookie, 'x-msrp-csrf': '1', origin: 'https://evil.example' },
    { cookie, 'x-msrp-csrf': '1', origin: 'null' },
  ]) {
    const res = await call(method, path, headers as Record<string, string>);
    expect([res.status, await code(res)]).toEqual([403, 'CSRF_REJECTED']);
  }
  expect(calls).toEqual([]);
});

test('AC-NFR-08: identity headers of a client are replaced or dropped', async () => {
  await call(
    'POST',
    '/auth/login',
    {
      ...SAFE,
      'content-type': 'application/json',
      'x-msrp-assertion': 'forged',
      'x-msrp-service-token': 'forged',
      'x-msrp-client-ip': '6.6.6.6',
      'x-forwarded-for': '1.1.1.1, 9.9.9.9',
      authorization: 'Bearer forged',
      cookie: RESIDENT,
    },
    '{"email":"a@example.test"}',
  );
  expect(calls[0]?.headers).toEqual({
    'x-msrp-service-token': 'gateway-credential',
    'x-msrp-client-ip': '9.9.9.9',
    'content-type': 'application/json',
  });
});

test('AC-NFR-02 AC-NFR-08: the catalog gets its credential and nothing from the client', async () => {
  for (const name of ['units', 'categories', 'limits']) {
    calls = [];
    const path = `/cities/7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01/${name}`;
    const res = await call('GET', `${path}?limit=1&cursor=a%2Fb`, {
      'x-msrp-assertion': 'forged',
      'x-msrp-service-token': 'forged',
      'x-msrp-client-ip': '6.6.6.6',
      authorization: 'Bearer forged',
      cookie: `${RESIDENT}; ${STAFF}`,
    });
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(calls).toEqual([
      expect.objectContaining({
        to: 'catalog',
        path: `/api/v1${path}`,
        query: '?limit=1&cursor=a%2Fb',
        headers: { 'x-msrp-service-token': 'catalog-credential' },
      }),
    ]);
  }
});

const MEDIA_ID = '5d1f3f0e-3c7a-4a52-9c1e-2f6b8d7a9e01';
test.each([
  ['/media', RESIDENT, 'RESIDENT'],
  ['/staff/media', STAFF, 'STAFF'],
])(
  'AC-09 ROLE-02: %s gets a signed identity and nothing else of the client',
  async (path, cookie, accountType) => {
    reply = { ...ok, status: 429, headers: { 'retry-after': '60' } };
    const headers = {
      ...SAFE,
      'content-type': 'application/json',
      'x-msrp-assertion': 'forged',
      'x-msrp-service-token': 'forged',
      authorization: 'Bearer forged',
      cookie,
    };
    const res = await call('POST', `${path}/uploads`, headers, '{"kind":"PHOTO"}');
    expect([res.status, res.headers.get('retry-after')]).toEqual([429, '60']);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const [asked, sent] = calls;
    expect(JSON.parse(asked?.body ?? '')).toMatchObject({ accountType, audience: 'media-service' });
    expect(sent).toMatchObject({ to: 'media', body: '{"kind":"PHOTO"}' });
    expect(sent?.headers).toEqual({
      'x-msrp-service-token': 'media-credential',
      'x-msrp-assertion': 'signed',
      'content-type': 'application/json',
    });
  },
);

const FORGED = {
  'x-msrp-assertion': 'forged',
  'x-msrp-service-token': 'forged',
  'x-user-id': MEDIA_ID,
  authorization: 'Bearer forged',
};
test('AC-29 PRV-01: complaint-service learns nothing about the visitor of a public page', async () => {
  for (const path of [`/complaints/${MEDIA_ID}`, `/objects/${MEDIA_ID}/complaints`]) {
    calls = [];
    const cookie = `${RESIDENT}; ${STAFF}`;
    const key = { 'idempotency-key': MEDIA_ID };
    const res = await call('GET', `${path}?limit=1`, { ...FORGED, ...key, cookie });
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(calls).toEqual([
      expect.objectContaining({
        ...{ to: 'complaint', path: `/api/v1${path}`, query: '?limit=1' },
        headers: { 'x-msrp-service-token': 'complaint-credential' },
      }),
    ]);
  }
});

test('AC-03 AC-14 CMP-09: a submission is passed on with its key and a signed identity', async () => {
  const headers = {
    ...{ ...SAFE, ...FORGED, cookie: `${RESIDENT}; ${STAFF}` },
    'content-type': 'application/json',
  };
  const sent = {
    'x-msrp-service-token': 'complaint-credential',
    'x-msrp-assertion': 'signed',
    'content-type': 'application/json',
  };
  reply = { ...ok, status: 429, headers: { 'retry-after': '43200' } };
  const res = await call(
    'POST',
    '/complaints',
    { ...headers, 'idempotency-key': 'a, b' },
    '{"a":1}',
  );
  expect([res.status, res.headers.get('retry-after')]).toEqual([429, '43200']);
  expect(JSON.parse(calls[0]?.body ?? '')).toMatchObject({
    ...{ accountType: 'RESIDENT', audience: 'complaint-service' },
  });
  expect(calls[1]).toMatchObject({ to: 'complaint', body: '{"a":1}' });
  expect(calls[1]?.headers).toEqual({ ...sent, 'idempotency-key': 'a, b' });

  await call('POST', '/complaints', headers, '{}');
  expect(calls.at(-1)?.headers).toEqual(sent);
  await call('PUT', `/complaints/${MEDIA_ID}/subscription`, {
    ...headers,
    'idempotency-key': 'a',
  });
  expect(calls.at(-1)?.headers).toEqual(sent);
});

test('AC-01 AC-05 ROLE-02: a staff action needs a staff session and a request of the portal', async () => {
  const path = `/staff/complaints/${MEDIA_ID}/take`;
  const headers = { ...SAFE, ...FORGED, 'content-type': 'application/json' };
  expect((await call('POST', path, { ...headers, cookie: RESIDENT }, '{}')).status).toBe(401);
  const { origin } = SAFE;
  for (const unsafe of [{ origin }, { ...SAFE, origin: 'https://evil.example' }]) {
    const res = await call('POST', path, { ...unsafe, cookie: STAFF }, '{}');
    expect([res.status, await code(res)]).toEqual([403, 'CSRF_REJECTED']);
  }
  expect(calls).toEqual([]);
  const cookie = `${RESIDENT}; ${STAFF}`;
  expect((await call('POST', path, { ...headers, cookie }, '{"version":1}')).status).toBe(200);
  expect(JSON.parse(calls[0]?.body ?? '')).toMatchObject({
    ...{ accountType: 'STAFF', audience: 'complaint-service' },
  });
  expect(calls[1]).toMatchObject({
    ...{ to: 'complaint', path: `/api/v1${path}`, body: '{"version":1}' },
    headers: {
      'x-msrp-service-token': 'complaint-credential',
      'x-msrp-assertion': 'signed',
      'content-type': 'application/json',
    },
  });
});

test('AC-55 ROLE-02: other complaint addresses do not exist', async () => {
  const both = { ...SAFE, cookie: `${RESIDENT}; ${STAFF}` };
  for (const [method, path] of [
    ['GET', '/complaints'],
    ['PATCH', `/complaints/${MEDIA_ID}`],
    ['POST', `/complaints/${MEDIA_ID}/subscription`],
    ['GET', `/complaints/${MEDIA_ID}/log`],
    ['DELETE', `/me/complaints/${MEDIA_ID}`],
    ['GET', `/staff/complaints/${MEDIA_ID}/take`],
    ['POST', `/staff/complaints/${MEDIA_ID}/reopen`],
    ['POST', '/staff/complaints/units'],
    ['POST', '/internal/staff/names'],
  ] as const) {
    expect((await call(method, path, both)).status, path).toBe(404);
  }
  expect((await call('GET', '/complaints/not-an-id', both)).status).toBe(400);
  expect(calls).toEqual([]);
});

test('stage2-city-statistics AC-03 ROLE-02 (gateway only): statistics are for a staff session', async () => {
  const path = '/staff/analytics/summary';
  expect((await call('GET', path)).status).toBe(401);
  expect((await call('GET', path, { ...FORGED, cookie: RESIDENT })).status).toBe(401);
  expect(calls).toEqual([]);
  const query = `?period=2026-01&period=2026-Q1&cityId=${MEDIA_ID.toUpperCase()}&x=%2F`;
  const res = await call('GET', path + query, { ...FORGED, cookie: `${RESIDENT}; ${STAFF}` });
  expect([res.status, res.headers.get('cache-control')]).toEqual([200, 'no-store']);
  expect(JSON.parse(calls[0]?.body ?? '')).toMatchObject({
    ...{ accountType: 'STAFF', audience: 'analytics-service' },
  });
  expect(calls[1]).toMatchObject({ to: 'analytics', path: `/api/v1${path}`, query });
  expect(calls[1]?.headers).toEqual({
    'x-msrp-service-token': 'analytics-credential',
    'x-msrp-assertion': 'signed',
  });
});

test('stage2-city-statistics AC-04 NFR-06 (gateway only): stopped statistics answer 502', async () => {
  analyticsDown = true;
  const res = await call('GET', '/staff/analytics/summary', { cookie: STAFF });
  expect([res.status, await code(res)]).toEqual([502, 'UPSTREAM_UNAVAILABLE']);
  expect((await call('GET', '/staff/complaints', { cookie: STAFF })).status).toBe(200);
});

test('stage2-city-statistics spec 5.1: no other address of statistics exists', async () => {
  const both = { ...SAFE, cookie: `${RESIDENT}; ${STAFF}` };
  for (const [method, path] of [
    ['POST', '/staff/analytics/summary'],
    ['GET', '/staff/analytics'],
    ['GET', '/staff/analytics/summary/more'],
    ['GET', '/analytics/summary'],
  ] as const) {
    expect((await call(method, path, both)).status, path).toBe(404);
  }
  expect(calls).toEqual([]);
});

test('AC-48 DF-08: other media addresses do not exist', async () => {
  const both = { ...SAFE, cookie: `${RESIDENT}; ${STAFF}` };
  for (const [method, path] of [
    ['POST', '/media'],
    ['PUT', `/media/${MEDIA_ID}`],
    ['POST', '/media/links'],
    ['GET', `/media/${MEDIA_ID}/file`],
    ['POST', '/internal/media/links'],
  ] as const) {
    expect((await call(method, path, both)).status, path).toBe(404);
  }
  expect((await call('GET', '/media/not-an-id', both)).status).toBe(400);
  expect(calls).toEqual([]);
});

test.each([
  '/internal/media/query',
  '/internal/sessions/introspect',
  '/api/v1/internal/email-requests/1',
  '/internal/cities/7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01/units',
])('AC-NFR-08: %s is not reachable', async (path) => {
  for (const variant of [path, `/api/v1/..%2f..${path}`, `/api/v1/%2e%2e/%2e%2e${path}`]) {
    const res = await fetch(`${base}${variant}`, { method: 'POST', headers: SAFE });
    expect(res.status).toBe(404);
  }
  expect(calls).toEqual([]);
});

test('AC-NFR-08: a path parameter cannot change the path', async () => {
  // `fetch` resolves dot segments, so the request is written by hand.
  const { hostname, port } = new URL(base);
  const { request } = await import('node:http');
  for (const path of [
    '/api/v1/cities/%2e%2e/units',
    '/api/v1/cities/..%2f..%2finternal/categories',
  ]) {
    const status = await new Promise((resolve) => {
      request({ hostname, port, path }, (res) => resolve(res.statusCode)).end();
    });
    expect(status, path).toBe(400);
  }
  expect(calls).toEqual([]);
});

test('a GET with an empty JSON body is passed on without a body', async () => {
  const { hostname, port } = new URL(base);
  const status = await new Promise((resolve, reject) => {
    const headers = { 'content-type': 'application/json', 'content-length': 0 };
    httpRequest({ hostname, port, path: '/api/v1/auth/providers', headers }, (res) => {
      res.resume();
      resolve(res.statusCode);
    })
      .on('error', reject)
      .end();
  });
  expect(status).toBe(200);
  expect(calls.at(-1)?.body).toBeUndefined();
});

test('passes cookies, redirects and Retry-After to the browser and forbids caching', async () => {
  reply = {
    status: 429,
    contentType: 'application/problem+json',
    body: '{"code":"RATE_LIMITED"}',
    headers: { 'retry-after': '60', 'cache-control': 'public' },
    setCookie: ['a=1', 'b=2'],
  };
  const res = await call('POST', '/auth/login', SAFE);
  expect(res.status).toBe(429);
  expect(res.headers.get('retry-after')).toBe('60');
  expect(res.headers.get('cache-control')).toBe('no-store');
  expect(res.headers.getSetCookie()).toEqual(['a=1', 'b=2']);
});

test('refuses broken and oversized bodies before calling a service', async () => {
  const headers = { ...SAFE, 'content-type': 'application/json' };
  const broken = await call('POST', '/auth/login', headers, '{"email":');
  expect([broken.status, await code(broken)]).toEqual([400, 'VALIDATION_FAILED']);
  const large = await call('POST', '/auth/login', headers, `{"email":"${'a'.repeat(20_000)}"}`);
  expect(large.status).toBe(413);
  expect(calls).toEqual([]);
});

test('AC-NFR-10 MAP-01: maps work while identity-service is down', async () => {
  identityDown = true;
  expect((await call('GET', '/cities')).status).toBe(200);
  const res = await call('GET', '/me', { cookie: RESIDENT });
  expect([res.status, await code(res)]).toEqual([502, 'UPSTREAM_UNAVAILABLE']);
});

test('every answer forbids type guessing and does not leak its address', async () => {
  for (const path of ['/cities', '/unknown']) {
    const { headers } = await call('GET', path);
    expect(headers.get('x-content-type-options')).toBe('nosniff');
    expect(headers.get('referrer-policy')).toBe('no-referrer');
  }
});

test('stage1-admin-categories AC-02: an admin route gets an assertion for the catalog', async () => {
  const id = '1e7f2f3e-52c5-4c0a-9d55-3f5a5b7a1c02';
  reply = { status: 204, contentType: 'application/json', body: '' };
  const res = await call('DELETE', `/admin/categories/${id}?version=3`, {
    ...{ ...SAFE, cookie: STAFF, 'x-msrp-assertion': 'forged', authorization: 'Bearer forged' },
  });
  expect([res.status, res.headers.get('cache-control')]).toEqual([204, 'no-store']);
  expect(JSON.parse(calls[0]?.body ?? '')).toMatchObject({
    ...{ accountType: 'STAFF', audience: 'catalog-service' },
  });
  expect(calls[1]).toMatchObject({ to: 'catalog', method: 'DELETE', query: '?version=3' });
  expect(calls[1]?.headers).toEqual({
    ...{ 'x-msrp-service-token': 'catalog-credential', 'x-msrp-assertion': 'signed' },
  });
});

test.each([
  ['PUT', '/admin/categories/..%2f..%2finternal', 400],
  ['PATCH', '/admin/categories/1e7f2f3e-52c5-4c0a-9d55-3f5a5b7a1c02', 404],
  ['GET', '/admin/categories/1e7f2f3e-52c5-4c0a-9d55-3f5a5b7a1c02', 404],
  ['GET', '/admin/categories', 404],
])('stage1-admin-categories AC-02: %s %s goes nowhere', async (method, path, status) => {
  expect((await call(method, path, { ...SAFE, cookie: STAFF })).status).toBe(status);
  expect(calls).toEqual([]);
});

test('stage3-cities AC-01 (gateway only) ADM-01 ROLE-02: the cities of the admins need a staff session', async () => {
  const one = `/admin/cities/${MEDIA_ID}`;
  const headers = { ...SAFE, ...FORGED, 'content-type': 'application/json' };
  for (const cookie of ['', RESIDENT]) {
    expect((await call('GET', '/admin/cities', { ...FORGED, cookie })).status).toBe(401);
    expect((await call('PUT', one, { ...headers, cookie }, '{}')).status).toBe(401);
    // stage3-new-city AC-01
    expect((await call('POST', '/admin/cities', { ...headers, cookie }, '{}')).status).toBe(401);
  }
  const cookie = `${RESIDENT}; ${STAFF}`;
  const res = await call('PUT', '/admin/cities/..%2fcities', { ...headers, cookie }, '{}');
  expect(res.status).toBe(400);
  expect(calls).toEqual([]);

  const list = await call('GET', '/admin/cities?limit=1&cursor=a%2Fb', { ...FORGED, cookie });
  expect([list.status, list.headers.get('cache-control')]).toEqual([200, 'no-store']);
  expect(JSON.parse(calls[0]?.body ?? '')).toMatchObject({
    ...{ accountType: 'STAFF', audience: 'geo-service' },
  });
  const sent = { 'x-msrp-service-token': 'geo-credential', 'x-msrp-assertion': 'signed' };
  expect(calls[1]).toMatchObject({
    ...{ to: 'geo', path: '/api/v1/admin/cities', query: '?limit=1&cursor=a%2Fb' },
  });
  expect(calls[1]?.headers).toEqual(sent);

  calls = [];
  expect((await call('PUT', one, { ...headers, cookie }, '{"version":1}')).status).toBe(200);
  expect(calls[1]).toMatchObject({ to: 'geo', path: `/api/v1${one}`, body: '{"version":1}' });
  expect(calls[1]?.headers).toEqual({ ...sent, 'content-type': 'application/json' });
});

test('stage3-new-city AC-01 (gateway only) ADM-01 ROLE-02: a new city is passed on as it was sent', async () => {
  const headers = { ...SAFE, ...FORGED, 'content-type': 'application/json' };
  const sent = '{"source":{"boundary":"5"}}';
  const cookie = `${RESIDENT}; ${STAFF}`;
  const unsafe = { ...FORGED, 'content-type': 'application/json' };
  expect((await call('POST', '/admin/cities', { ...unsafe, cookie }, sent)).status).toBe(403);
  expect(calls).toEqual([]);
  const res = await call('POST', '/admin/cities', { ...headers, cookie }, sent);
  expect([res.status, res.headers.get('cache-control')]).toEqual([200, 'no-store']);
  expect(calls[1]).toMatchObject({ to: 'geo', path: '/api/v1/admin/cities', body: sent });
  expect(calls[1]?.headers).toEqual({
    ...{ 'x-msrp-service-token': 'geo-credential', 'x-msrp-assertion': 'signed' },
    'content-type': 'application/json',
  });
});

test('stage3-map-prepare AC-01 AC-NFR-02 stage3-map-publish AC-01 (gateway only) ADM-01 ROLE-02: the map of a city needs a staff session', async () => {
  const map = `/admin/cities/${MEDIA_ID}/map-update`;
  const routes = [
    ['GET', map],
    ['POST', map],
    ['POST', `${map}/${MEDIA_ID}/cancel`],
    ['POST', `${map}/${MEDIA_ID}/publish`],
    ['GET', `${map}/${MEDIA_ID}/effects`],
  ] as const;
  const headers = { ...SAFE, ...FORGED };
  const cookie = `${RESIDENT}; ${STAFF}`;
  for (const [method, path] of routes) {
    expect((await call(method, path, { ...headers, cookie: RESIDENT })).status).toBe(401);
  }
  for (const [method, path] of [
    ['POST', `${map}/not-an-id/cancel`],
    ['POST', `${map}/..%2f..%2finternal/cancel`],
    ['POST', `${map}/not-an-id/publish`],
    ['GET', `${map}/not-an-id/effects`],
    ['POST', `/admin/cities/not-an-id/map-update/${MEDIA_ID}/publish`],
    ['GET', `/admin/cities/not-an-id/map-update/${MEDIA_ID}/effects`],
    ['GET', '/admin/cities/not-an-id/map-update'],
    ['POST', '/admin/cities/not-an-id/map-update'],
  ] as const) {
    expect((await call(method, path, { ...headers, cookie })).status, path).toBe(400);
  }
  expect(calls).toEqual([]);

  for (const [method, path] of routes) {
    calls = [];
    const res = await call(method, path, { ...headers, cookie });
    expect([res.status, res.headers.get('cache-control')]).toEqual([200, 'no-store']);
    expect(calls[1]).toMatchObject({ to: 'geo', path: `/api/v1${path}` });
    expect(calls[1]?.headers).toMatchObject({
      ...{ 'x-msrp-service-token': 'geo-credential', 'x-msrp-assertion': 'signed' },
    });
  }
});

test('stage3-map-publish AC-01 AC-06 (gateway only) ADM-01: a confirmation is passed on as it was sent', async () => {
  const path = `/admin/cities/${MEDIA_ID}/map-update/${MEDIA_ID}/publish`;
  calls = [];
  const headers = { ...SAFE, cookie: STAFF, 'content-type': 'application/json' };
  const res = await call('POST', path, headers, '{"reviewed":true}');
  expect(res.status).toBe(200);
  // geo-service refuses a body with anything else.
  expect(calls[1]).toMatchObject({ to: 'geo', path: `/api/v1${path}`, body: '{"reviewed":true}' });
});

const BOUNDARIES = `/admin/cities/${MEDIA_ID}/boundary-draft`;
const withJson = { ...SAFE, 'content-type': 'application/json' };
const padded = (bytes: number) => '{"version":1}'.padEnd(bytes, ' ');

test('stage3-boundary-drafts AC-01 (gateway only) ADM-11 D-07: the draft of boundaries needs a staff session', async () => {
  for (const method of ['GET', 'PUT']) {
    const body = method === 'PUT' ? padded(20) : undefined;
    for (const cookie of ['', RESIDENT]) {
      const res = await call(method, BOUNDARIES, { ...withJson, ...FORGED, cookie }, body);
      expect(res.status, method).toBe(401);
    }
    calls = [];
    for (const id of ['not-an-id', '..%2f..%2finternal']) {
      const path = `/admin/cities/${id}/boundary-draft`;
      expect((await call(method, path, { ...withJson, cookie: STAFF }, body)).status).toBe(400);
    }
    expect(calls).toEqual([]);

    const res = await call(method, BOUNDARIES, { ...withJson, ...FORGED, cookie: STAFF }, body);
    expect([res.status, res.headers.get('cache-control')]).toEqual([200, 'no-store']);
    // The session is asked once.
    expect(calls.map(({ to }) => to)).toEqual(['identity', 'geo']);
    expect(calls[1]).toMatchObject({
      ...{ method, path: `/api/v1${BOUNDARIES}`, ...(body && { body: '{"version":1}' }) },
      headers: { 'x-msrp-service-token': 'geo-credential', 'x-msrp-assertion': 'signed' },
    });
    calls = [];
  }
});

test('stage3-boundary-preview AC-08 (gateway only) ADM-11: the changes of a draft need a staff session and get their query', async () => {
  const path = `${BOUNDARIES}/changes?version=2&base=${'a'.repeat(64)}`;
  for (const cookie of ['', RESIDENT]) {
    expect((await call('GET', path, { ...FORGED, cookie })).status).toBe(401);
  }
  calls = [];
  const wrong = '/admin/cities/not-an-id/boundary-draft/changes';
  expect((await call('GET', wrong, { cookie: STAFF })).status).toBe(400);
  expect(calls).toEqual([]);
  const res = await call('GET', path, { ...FORGED, cookie: STAFF });
  expect([res.status, res.headers.get('cache-control')]).toEqual([200, 'no-store']);
  expect(calls.map(({ to }) => to)).toEqual(['identity', 'geo']);
  expect([calls[1]?.method, `${calls[1]?.path}${calls[1]?.query}`]).toEqual([
    'GET',
    `/api/v1${path}`,
  ]);
});

test('stage3-boundary-publish AC-03 (gateway only) ADM-11: borders are published with a staff session and from the application only', async () => {
  const path = `${BOUNDARIES}/publication`;
  const body = JSON.stringify({ version: 1 });
  for (const cookie of ['', RESIDENT]) {
    expect((await call('GET', path, { ...FORGED, cookie })).status).toBe(401);
    expect((await call('POST', path, { ...withJson, cookie }, body)).status).toBe(401);
  }
  calls = [];
  const foreign = { 'content-type': 'application/json', cookie: STAFF };
  expect((await call('POST', path, foreign, body)).status).toBe(403);
  const wrong = '/admin/cities/not-an-id/boundary-draft/publication';
  for (const method of ['GET', 'POST']) {
    const sent = method === 'POST' ? body : undefined;
    expect((await call(method, wrong, { ...withJson, cookie: STAFF }, sent)).status).toBe(400);
  }
  expect(calls).toEqual([]);
  for (const method of ['GET', 'POST']) {
    const sent = method === 'POST' ? body : undefined;
    const res = await call(method, path, { ...withJson, ...FORGED, cookie: STAFF }, sent);
    expect([res.status, res.headers.get('cache-control')]).toEqual([200, 'no-store']);
    expect(calls.map(({ to }) => to)).toEqual(['identity', 'geo']);
    expect([calls[1]?.method, calls[1]?.path]).toEqual([method, `/api/v1${path}`]);
    calls = [];
  }
});

test('stage3-boundary-drafts AC-NFR-02 (gateway only) D-09 G-7: only a saved draft may be large', async () => {
  const headers = { ...withJson, cookie: STAFF };
  const zip = (bytes: number) => new Uint8Array(gzipSync(padded(bytes)));
  const sendZipped = (bytes: number) =>
    fetch(`${base}/api/v1${BOUNDARIES}`, {
      ...{ method: 'PUT', headers: { ...headers, 'content-encoding': 'gzip' }, body: zip(bytes) },
    });
  for (const bytes of [150_000, 262_144]) {
    expect((await call('PUT', BOUNDARIES, headers, padded(bytes))).status).toBe(200);
    expect((await sendZipped(bytes)).status).toBe(200);
  }
  expect((await call('PUT', BOUNDARIES, headers, padded(262_145))).status).toBe(413);
  expect((await sendZipped(262_145)).status).toBe(413);

  const large = padded(20_000);
  calls = [];
  for (const [method, path] of [
    ['POST', '/staff/auth/login'],
    ['POST', '/auth/login'],
    ['PUT', `/admin/cities/${MEDIA_ID}`],
    ['POST', BOUNDARIES],
    ['PUT', `${BOUNDARIES}/x`],
    ['POST', `/admin/cities?next=/api/v1${BOUNDARIES}`],
  ] as const) {
    for (const cookie of ['', STAFF]) {
      const res = await call(method, path, { ...withJson, cookie }, large);
      expect(res.status, `${method} ${path}`).toBe(413);
    }
  }
  expect(calls).toEqual([]);
});

/** The status that comes back before a byte of the body was sent. */
const beforeBody = (headers: Record<string, string>) =>
  new Promise<number | undefined>((resolve, reject) => {
    const req = httpRequest(`${base}/api/v1${BOUNDARIES}`, {
      ...{ method: 'PUT', headers: { ...headers, 'content-length': '200000' } },
    });
    req.on('response', (res) => {
      resolve(res.statusCode);
      req.destroy();
    });
    req.on('error', reject);
    req.flushHeaders();
  });

test('stage3-boundary-drafts AC-NFR-02 (gateway only) D-09 G-7: a large body is read only after CSRF and the session', async () => {
  const foreign = { 'content-type': 'application/json', cookie: STAFF };
  const other = { ...withJson, origin: 'https://evil.example', cookie: STAFF };
  for (const [headers, status] of [
    ...[[foreign, 403] as const, [other, 403] as const, [withJson, 401] as const],
    [{ ...withJson, cookie: RESIDENT }, 401] as const,
  ]) {
    expect(await beforeBody(headers)).toBe(status);
    expect((await call('PUT', BOUNDARIES, headers, '{"broken')).status).toBe(status);
    expect((await call('PUT', BOUNDARIES, headers, padded(262_145))).status).toBe(status);
  }
  expect(calls.filter(({ to }) => to === 'geo')).toEqual([]);
});

test('stage3-boundary-drafts AC-NFR-03 (gateway only) NFR-06 G-5: no body ends in a server error', async () => {
  const headers = { ...withJson, cookie: STAFF };
  const broken = await call('PUT', BOUNDARIES, headers, '{"broken');
  expect([broken.status, await code(broken)]).toEqual([400, 'VALIDATION_FAILED']);
  expect(calls.filter(({ to }) => to === 'geo')).toEqual([]);
  // Refused here or passed on to geo-service, which refuses it: `pass-on.spec.ts`.
  const deep = '['.repeat(100_000) + ']'.repeat(100_000);
  for (const body of [deep, `{"districts":${deep}}`]) {
    expect([200, 400]).toContain((await call('PUT', BOUNDARIES, headers, body)).status);
  }
  // geo-service refuses a request without a body.
  const plain = { ...headers, 'content-type': 'text/plain' };
  await call('PUT', BOUNDARIES, plain, padded(100));
  expect(calls.at(-1)).toMatchObject({ to: 'geo' });
  expect(calls.at(-1)).not.toHaveProperty('body');
});

test('stage3-cities AC-01 (gateway only) ROLE-02: no other way to change a city exists', async () => {
  const both = { ...SAFE, cookie: `${RESIDENT}; ${STAFF}` };
  for (const [method, path] of [
    ['DELETE', `/admin/cities/${MEDIA_ID}`],
    ['PATCH', `/admin/cities/${MEDIA_ID}`],
    ['GET', `/admin/cities/${MEDIA_ID}`],
    ['PUT', `/cities/${MEDIA_ID}`],
  ] as const) {
    expect((await call(method, path, both)).status, `${method} ${path}`).toBe(404);
  }
  expect(calls).toEqual([]);
});

test('stage3-boundary-page AC-NFR-03 (gateway only) D-12 G-9: no other spelling of the address gets the larger limit without a session', async () => {
  const capital = BOUNDARIES.replace('boundary-draft', 'Boundary-Draft');
  const large = padded(150_000);
  expect((await call('PUT', capital, { ...withJson, cookie: STAFF }, large)).status).toBe(200);
  expect((await call('PUT', capital, withJson, large)).status).toBe(401);
  calls = [];
  const slash = await call('PUT', `${BOUNDARIES}/`, { ...withJson, cookie: STAFF }, large);
  expect(slash.status).toBe(413);
  expect(calls).toEqual([]);
});

test('stage3-district-follow AC-02 (gateway only) ADM-04: a district is given back with a staff session and from the application only', async () => {
  const cityId = BOUNDARIES.split('/')[3]!;
  const path = `/admin/cities/${cityId}/districts/${cityId}/follow-osm`;
  const body = JSON.stringify({ follow: true, version: 1 });
  for (const cookie of ['', RESIDENT]) {
    expect((await call('PUT', path, { ...withJson, cookie }, body)).status).toBe(401);
  }
  calls = [];
  const foreign = { 'content-type': 'application/json', cookie: STAFF };
  expect((await call('PUT', path, foreign, body)).status).toBe(403);
  for (const wrong of [
    `/admin/cities/not-an-id/districts/${cityId}/follow-osm`,
    `/admin/cities/${cityId}/districts/not-an-id/follow-osm`,
  ]) {
    expect((await call('PUT', wrong, { ...withJson, cookie: STAFF }, body)).status).toBe(400);
  }
  expect(calls).toEqual([]);
  const res = await call('PUT', path, { ...withJson, ...FORGED, cookie: STAFF }, body);
  expect([res.status, res.headers.get('cache-control')]).toEqual([200, 'no-store']);
  expect(calls.map(({ to }) => to)).toEqual(['identity', 'geo']);
  expect([calls[1]?.method, calls[1]?.path]).toEqual(['PUT', `/api/v1${path}`]);
});
