import { randomUUID } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import { expect, test } from '@playwright/test';
import { PORTS, stackEnv } from '../stack/env.ts';
import { MARKER, submitted } from './fixtures/complaints.ts';
import { accountId, ownRow, sentFile } from './fixtures/media.ts';
import { resolved } from './fixtures/moderation.ts';
import { remember } from './fixtures/secrets.ts';
import { member, note, placeOf, UNKNOWN, unitNamed } from './fixtures/staff-work.ts';
import { CITY_A, rootVisitor, signedInResident } from './fixtures/people.ts';
import type { Visitor } from './fixtures/visitor.ts';
import { MATRIX } from './permissions/matrix.ts';

/** Moved from identity-service to catalog-service. Exact paths, so no other check is lost. */
const TOKEN = 'x-msrp-service-token';
const CATALOG_PATHS = [
  '/cities/{cityId}/units',
  '/cities/{cityId}/categories',
  '/cities/{cityId}/limits',
  '/cities/{cityId}/rejection-reasons',
];
const COMPLAINT_PATHS = [
  '/complaints',
  '/complaints/{id}',
  '/complaints/{id}/subscription',
  '/me/complaints',
  '/me/complaints/{id}',
  '/complaints/{id}/reopen',
  '/me/followed-complaints/{id}',
  '/me/similar-complaints',
  '/staff/moderation',
  '/staff/complaints/{id}/moderation',
  '/objects/{id}/complaints',
  ...['', '/units', '/{id}'].map((rest) => `/staff/complaints${rest}`),
  ...['take', 'release', 'transfer', 'reject', 'close'].map((it) => `/staff/complaints/{id}/${it}`),
];

/** The admin routes of the catalog. Not in `CATALOG_PATHS`, which are public. */
const ADMIN_PATHS = [
  '/admin/cities/{cityId}/categories',
  '/admin/cities/{cityId}/departments',
  '/admin/cities/{cityId}/routing-rules',
  '/admin/cities/{cityId}/units',
  '/admin/cities/{cityId}/settings',
  '/admin/cities/{cityId}/rejection-reasons',
  '/admin/rejection-reasons/{id}',
  '/admin/units/{id}/overdue-threshold',
  '/admin/categories/{id}/routing-rules/{districtId}',
  '/admin/categories/{id}',
  '/admin/departments/{id}',
];

/** The admin routes of geo-service, whose other routes are public. */
const GEO_ADMIN_PATHS = [
  ...['/admin/cities', '/admin/cities/{cityId}', '/admin/cities/{cityId}/map-update'],
  ...['', '/changes', '/publication'].map((it) => `/admin/cities/{cityId}/boundary-draft${it}`),
  '/admin/cities/{cityId}/districts/{districtId}/follow-osm',
  ...['cancel', 'publish', 'effects'].map(
    (it) => `/admin/cities/{cityId}/map-update/{updateId}/${it}`,
  ),
];

const ANALYTICS_PATH = '/staff/analytics/summary';
const MEDIA_LISTS = ['/media', '/staff/media'];
const MEDIA_PATHS = MATRIX.filter(
  ({ path }) => MEDIA_LISTS.includes(path) || /^(\/staff)?\/media\//.test(path),
);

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
      `/api/v1${path.replace(/\{\w+\}/g, CITY_A)}`,
      INVENTED,
    );
    expect([400, 401], `${method} ${path}`).toContain(status);
  }
});

test('AC-NFR-08 ROLE-02: identity-service answers nobody but the gateway', async () => {
  const operations = MATRIX.filter(
    (operation) =>
      !/districts|^\/cities$|^\/objects/.test(operation.path) &&
      !CATALOG_PATHS.includes(operation.path) &&
      !ADMIN_PATHS.includes(operation.path) &&
      !GEO_ADMIN_PATHS.includes(operation.path) &&
      !COMPLAINT_PATHS.includes(operation.path) &&
      operation.path !== ANALYTICS_PATH &&
      !MEDIA_PATHS.includes(operation),
  );
  expect(operations.length).toBeGreaterThan(25);
  for (const { method, path } of operations) {
    const target = `/api/v1${path.replace(/\{\w+\}/g, CITY_A)}`;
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

test('stage1-admin-categories AC-02 stage1-admin-departments stage1-admin-routes stage1-admin-settings stage1-admin-reasons AC-01 stage2-overdue-threshold AC-03 ROLE-02: the catalog changes nothing without a signed admin', async () => {
  const env = stackEnv();
  const operations = MATRIX.filter(({ path }) => ADMIN_PATHS.includes(path));
  expect(operations).toHaveLength(17);
  const as = (token: string) => ({ ...INVENTED, [TOKEN]: token });
  const unsigned = { 'content-type': 'application/json', [TOKEN]: env.CATALOG_GATEWAY_TOKEN };
  for (const { method, path } of operations) {
    const target = `/api/v1${path.replace(/\{\w+\}/g, CITY_A)}`;
    for (const headers of [
      ...[{}, INVENTED, as(env.CATALOG_IDENTITY_TOKEN), as(env.CATALOG_COMPLAINT_TOKEN)],
      as(env.CATALOG_NOTIFICATION_TOKEN),
      // The right credential with an identity that nobody signed, and without any.
      ...[as(env.CATALOG_GATEWAY_TOKEN), unsigned],
    ]) {
      expect(await send(PORTS.catalog, method, target, headers), `${method} ${path}`).toBe(401);
    }
  }
});

test('stage3-cities AC-01 stage3-map-publish AC-01 stage3-new-city AC-01 (direct calls only) ADM-01 ROLE-02: geo-service changes nothing without a signed admin, and its public reads stay open', async () => {
  const env = stackEnv();
  const operations = MATRIX.filter(({ path }) => GEO_ADMIN_PATHS.includes(path));
  expect(operations).toHaveLength(14);
  const own = { [TOKEN]: env.GEO_GATEWAY_TOKEN };
  for (const { method, path } of operations) {
    const target = `/api/v1${path.replace(/\{\w+\}/g, CITY_A)}`;
    for (const headers of [
      ...[{}, INVENTED, { ...INVENTED, [TOKEN]: env.CATALOG_GATEWAY_TOKEN }],
      // The right credential with an identity that nobody signed, and without any.
      ...[
        { ...INVENTED, ...own },
        { 'content-type': 'application/json', ...own },
      ],
    ]) {
      expect(await send(PORTS.geo, method, target, headers), `${method} ${path}`).toBe(401);
    }
  }
  const { objectId } = await placeOf(await unitNamed('Road service'));
  for (const path of [
    ...['/health/live', '/health/ready', '/api/v1/cities', `/api/v1/cities/${CITY_A}/districts`],
    `/api/v1/objects/search?cityId=${CITY_A}&q=${encodeURIComponent('Test')}`,
    ...['', '/nearby'].map((rest) => `/api/v1/objects/${objectId}${rest}`),
  ]) {
    expect(await send(PORTS.geo, 'GET', path), path).toBe(200);
  }
  // Only a street has sections, so 404 is the answer about a building. The guard would say 401.
  expect(await send(PORTS.geo, 'GET', `/api/v1/objects/${objectId}/segments`)).toBe(404);
});

test('stage3-disabled-city AC-NFR-01 (direct calls only) ROLE-02 E-09: the list of every city is open to three services only', async () => {
  const env = stackEnv();
  const path = '/internal/cities';
  const ask = (port: number, target: string, token?: string, method = 'GET') =>
    send(port, method, target, {
      ...{ 'content-type': 'application/json', ...(token && { [TOKEN]: token }) },
    });
  const services = [env.GEO_ANALYTICS_TOKEN, env.GEO_IDENTITY_TOKEN, env.GEO_COMPLAINT_TOKEN];
  expect(new Set([...services, env.GEO_GATEWAY_TOKEN]).size).toBe(4);
  for (const token of [undefined, 'guess', env.GEO_GATEWAY_TOKEN, env.CATALOG_COMPLAINT_TOKEN]) {
    expect(await ask(PORTS.geo, path, token)).toBe(401);
  }
  expect(await send(PORTS.geo, 'GET', path, INVENTED)).toBe(401);
  const admin = MATRIX.filter((operation) => GEO_ADMIN_PATHS.includes(operation.path));
  expect(admin).toHaveLength(14);
  for (const token of services) {
    expect(await ask(PORTS.geo, path, token)).toBe(200);
    for (const { method, path: closed } of admin) {
      const target = `/api/v1${closed.replace(/\{\w+\}/g, CITY_A)}`;
      expect(await ask(PORTS.geo, target, token, method), `${method} ${closed}`).toBe(401);
    }
    for (const outside of [path, `/api/v1${path}`]) {
      expect(await ask(PORTS.gateway, outside, token), outside).toBe(404);
    }
  }
});

test('stage3-new-city-catalog AC-01 (direct calls only) ADM-01 ROLE-02 D-01: only the catalog and, for stage3-new-city-staff AC-04, identity read the cities that are not open, and their credentials open nothing else', async () => {
  const env = stackEnv();
  const path = '/internal/prepared-cities';
  const ask = (port: number, target: string, token?: string, method = 'GET') =>
    send(port, method, target, {
      ...{ 'content-type': 'application/json', ...(token && { [TOKEN]: token }) },
    });
  const others = [env.GEO_GATEWAY_TOKEN, env.GEO_ANALYTICS_TOKEN, env.GEO_COMPLAINT_TOKEN];
  const readers = [env.GEO_CATALOG_TOKEN, env.GEO_IDENTITY_TOKEN];
  expect(new Set([...others, ...readers]).size).toBe(5);
  for (const token of [undefined, 'guess', ...others, env.CATALOG_COMPLAINT_TOKEN]) {
    expect(await ask(PORTS.geo, path, token)).toBe(401);
  }
  expect(await send(PORTS.geo, 'GET', path, INVENTED)).toBe(401);
  expect(await ask(PORTS.geo, '/internal/cities', env.GEO_CATALOG_TOKEN)).toBe(401);
  const admin = MATRIX.filter((operation) => GEO_ADMIN_PATHS.includes(operation.path));
  expect(admin).toHaveLength(14);
  for (const own of readers) {
    expect(await ask(PORTS.geo, path, own)).toBe(200);
    for (const { method, path: closed } of admin) {
      const target = `/api/v1${closed.replace(/\{\w+\}/g, CITY_A)}`;
      expect(await ask(PORTS.geo, target, own, method), `${method} ${closed}`).toBe(401);
    }
    for (const outside of [path, `/api/v1${path}`]) {
      expect(await ask(PORTS.gateway, outside, own), outside).toBe(404);
    }
  }
});

test('stage1-admin-categories AC-02 D-20: only the catalog asks whether a category has complaints', async () => {
  const env = stackEnv();
  const path = `/internal/categories/${CITY_A}/complaints`;
  const ask = (token?: string) =>
    send(PORTS.complaint, 'GET', path, token ? { [TOKEN]: token } : {});
  for (const token of [
    ...[undefined, 'guess', env.COMPLAINT_GATEWAY_TOKEN, env.COMPLAINT_NOTIFICATION_TOKEN],
    env.CATALOG_COMPLAINT_TOKEN,
  ]) {
    expect(await ask(token)).toBe(401);
  }
  const own = env.COMPLAINT_CATALOG_TOKEN;
  expect(await ask(own)).toBe(200);
  // It opens nothing else there.
  const as = { [TOKEN]: own };
  const recipients = `/internal/complaints/${CITY_A}/recipients?event=closed&resolutionNo=1`;
  for (const other of [recipients, `/api/v1/complaints/${CITY_A}`]) {
    expect(await send(PORTS.complaint, 'GET', other, as), other).toBe(401);
  }
  expect(await send(PORTS.gateway, 'GET', path, as)).toBe(404);
  expect(await send(PORTS.gateway, 'GET', `/api/v1${path}`, as)).toBe(404);
});

test('stage3-map-publish AC-01 (the internal read only) ADM-04 ROLE-02: only geo-service counts the open complaints of a city', async () => {
  const env = stackEnv();
  const path = `/internal/cities/${CITY_A}/open-complaints`;
  const ask = (token?: string) =>
    send(PORTS.complaint, 'GET', path, token ? { [TOKEN]: token } : {});
  for (const token of [
    ...[undefined, 'guess', env.COMPLAINT_GATEWAY_TOKEN, env.COMPLAINT_NOTIFICATION_TOKEN],
    ...[env.COMPLAINT_CATALOG_TOKEN, env.COMPLAINT_ANALYTICS_TOKEN, env.GEO_COMPLAINT_TOKEN],
  ]) {
    expect(await ask(token)).toBe(401);
  }
  expect(await send(PORTS.complaint, 'GET', path, INVENTED)).toBe(401);
  const own = env.COMPLAINT_GEO_TOKEN;
  expect(await ask(own)).toBe(200);
  // It opens nothing else there.
  const as = { [TOKEN]: own };
  const recipients = `/internal/complaints/${CITY_A}/recipients?event=closed&resolutionNo=1`;
  for (const other of [
    ...[recipients, `/internal/categories/${CITY_A}/complaints`],
    `/api/v1/complaints/${CITY_A}`,
  ]) {
    expect(await send(PORTS.complaint, 'GET', other, as), other).toBe(401);
  }
  expect(await send(PORTS.gateway, 'GET', path, as)).toBe(404);
  expect(await send(PORTS.gateway, 'GET', `/api/v1${path}`, as)).toBe(404);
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

test('stage1-media AC-48 ROLE-02: media-service answers nobody but its two callers', async () => {
  const { MEDIA_GATEWAY_TOKEN, MEDIA_COMPLAINT_TOKEN } = stackEnv();
  const as = (token: string) => ({ 'content-type': 'application/json', [TOKEN]: token });
  expect(MEDIA_PATHS).toHaveLength(10);
  for (const { method, path } of MEDIA_PATHS) {
    const target = `/api/v1${path.replace('{id}', CITY_A)}`;
    for (const headers of [{}, INVENTED, as(MEDIA_COMPLAINT_TOKEN), as(MEDIA_GATEWAY_TOKEN)]) {
      // The last one is the right credential without the identity of a person.
      expect(await send(PORTS.media, method, target, headers), `${method} ${path}`).toBe(401);
    }
  }
  const { visitor } = await signedInResident();
  const id = await sentFile(visitor, 'resident');
  const before = await ownRow(id);
  const session = {
    cookie: `__Host-msrp_resident=${await visitor.cookie('__Host-msrp_resident')}`,
  };
  const inside = ['attachments', 'releases', 'query', 'links'].map(
    (name) => `/internal/media/${name}`,
  );
  for (const path of inside) {
    for (const headers of [{}, INVENTED, as(MEDIA_GATEWAY_TOKEN), { ...INVENTED, ...session }]) {
      expect(await send(PORTS.media, 'POST', path, headers), path).toBe(401);
    }
    // The right credential gets as far as the check of the body.
    expect(await send(PORTS.media, 'POST', path, as(MEDIA_COMPLAINT_TOKEN)), path).toBe(400);
  }
  expect(await ownRow(id)).toEqual(before);
});

test('stage1-media AC-48: the file limits are open to media-service only, and nothing else is', async () => {
  const { CATALOG_MEDIA_TOKEN, CATALOG_GATEWAY_TOKEN, CATALOG_IDENTITY_TOKEN } = stackEnv();
  const limits = `/internal/cities/${CITY_A}/file-limits`;
  const get = (path: string, token?: string) =>
    send(PORTS.catalog, 'GET', path, token ? { [TOKEN]: token } : {});
  for (const token of [undefined, CATALOG_GATEWAY_TOKEN, CATALOG_IDENTITY_TOKEN]) {
    expect(await get(limits, token)).toBe(401);
  }
  expect(await get(limits, CATALOG_MEDIA_TOKEN)).toBe(200);
  for (const path of [
    `/internal/cities/${CITY_A}/units`,
    ...CATALOG_PATHS.map((path) => `/api/v1${path.replace('{cityId}', CITY_A)}`),
  ]) {
    expect(await get(path, CATALOG_MEDIA_TOKEN), path).toBe(401);
  }
});

/** What the gateway gets from identity-service about the session of a person. */
async function assertionOf(person: Visitor, accountType: 'RESIDENT' | 'STAFF', audience: string) {
  const token = await person.cookie(`__Host-msrp_${accountType.toLowerCase()}`);
  const response = await fetch(`http://localhost:${PORTS.identity}/internal/sessions/introspect`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      [TOKEN]: process.env.IDENTITY_GATEWAY_TOKEN ?? '',
    },
    body: JSON.stringify({ token, accountType, audience }),
  });
  return ((await response.json()) as { assertion: string }).assertion;
}

test('stage2-city-statistics AC-03 (direct calls only) ROLE-02: analytics-service answers nobody but the gateway', async () => {
  const env = stackEnv();
  const [controller, { visitor: resident }] = await Promise.all([
    member(await rootVisitor(), 'CONTROLLER'),
    signedInResident(),
  ]);
  const signed = async (person: Visitor, type: 'RESIDENT' | 'STAFF', audience: string) => ({
    'x-msrp-assertion': await assertionOf(person, type, audience),
  });
  const right = await signed(controller.visitor, 'STAFF', 'analytics-service');
  const as = (token: string) => ({ [TOKEN]: token });
  const own = as(env.ANALYTICS_GATEWAY_TOKEN);
  const ask = (headers: object) =>
    send(PORTS.analytics, 'GET', `/api/v1${ANALYTICS_PATH}`, headers);
  expect(await ask({ ...own, ...right })).toBe(200);
  for (const headers of [
    ...[{}, INVENTED, right, own, { ...INVENTED, ...own }],
    { ...right, ...as(env.COMPLAINT_ANALYTICS_TOKEN) },
    { ...right, ...as(env.COMPLAINT_GATEWAY_TOKEN) },
    { ...own, ...(await signed(controller.visitor, 'STAFF', 'complaint-service')) },
    { ...own, ...(await signed(resident, 'RESIDENT', 'analytics-service')) },
  ]) {
    expect(await ask(headers)).toBe(401);
  }
});

test('stage1-complaints AC-55 ROLE-02: complaint-service answers nobody but the gateway', async () => {
  const { COMPLAINT_GATEWAY_TOKEN, MEDIA_COMPLAINT_TOKEN, CATALOG_COMPLAINT_TOKEN } = stackEnv();
  const { visitor } = await signedInResident();
  const introspected = (audience: string) => assertionOf(visitor, 'RESIDENT', audience);
  const own = { 'content-type': 'application/json', [TOKEN]: COMPLAINT_GATEWAY_TOKEN };
  const right = { 'x-msrp-assertion': await introspected('complaint-service') };
  const wrong = { 'x-msrp-assertion': await introspected('media-service') };
  const operations = MATRIX.filter(({ path }) => COMPLAINT_PATHS.includes(path));
  expect(operations).toHaveLength(21);
  for (const { method, path } of operations) {
    const target = `/api/v1${path.replace('{id}', CITY_A)}`;
    const isPublic = /^\/(complaints|objects)\/\{id\}(\/complaints)?$/.test(path);
    const refused = [
      ...[{}, INVENTED, right],
      ...[MEDIA_COMPLAINT_TOKEN, CATALOG_COMPLAINT_TOKEN].map((token) => ({
        ...{ ...right, [TOKEN]: token },
      })),
      ...(isPublic ? [] : [own, { ...own, ...wrong }]),
    ];
    for (const headers of refused) {
      expect(await send(PORTS.complaint, method, target, headers), `${method} ${path}`).toBe(401);
    }
    const open = await send(PORTS.complaint, method, target, { ...own, ...right });
    // The right credential with a resident opens no staff route (stage1-queue AC-01).
    const answers = path.startsWith('/staff/') ? [401] : [200, 204, 400, 404];
    expect(answers, `${method} ${path}`).toContain(open);
  }
});

test('stage1-complaints AC-55: the submission rules are open to complaint-service only', async () => {
  const env = stackEnv();
  const query = `categoryId=${CITY_A}&districtId=${CITY_A}`;
  const rules = `/internal/cities/${CITY_A}/submission-rules?${query}`;
  const get = (path: string, token?: string) =>
    send(PORTS.catalog, 'GET', path, token ? { [TOKEN]: token } : {});
  for (const token of [
    ...[undefined, 'guess', env.CATALOG_GATEWAY_TOKEN, env.CATALOG_IDENTITY_TOKEN],
    env.CATALOG_MEDIA_TOKEN,
  ]) {
    expect(await get(rules, token)).toBe(401);
  }
  expect(await get(rules, env.CATALOG_COMPLAINT_TOKEN)).toBe(200);
  for (const path of [
    `/internal/cities/${CITY_A}/file-limits`,
    ...CATALOG_PATHS.map((path) => `/api/v1${path.replace('{cityId}', CITY_A)}`),
  ]) {
    expect(await get(path, env.CATALOG_COMPLAINT_TOKEN), path).toBe(401);
  }
});

test('stage1-queue AC-65 D-08: names of staff are open to complaint-service only', async () => {
  const env = stackEnv();
  const { IDENTITY_GATEWAY_TOKEN = '', IDENTITY_NOTIFICATION_TOKEN = '' } = process.env;
  expect([IDENTITY_GATEWAY_TOKEN, IDENTITY_NOTIFICATION_TOKEN]).not.toContain('');
  const root = await rootVisitor();
  const admin = await root.json<{ id: string }>(root.get('/staff/me', 200));
  const names = (token: string | undefined, ids: string[]) =>
    fetch(`http://localhost:${PORTS.identity}/internal/staff/names`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token && { [TOKEN]: token }) },
      body: JSON.stringify({ ids }),
    });
  const others = [IDENTITY_GATEWAY_TOKEN, IDENTITY_NOTIFICATION_TOKEN, env.CATALOG_COMPLAINT_TOKEN];
  for (const token of [undefined, 'guess', ...others, env.MEDIA_COMPLAINT_TOKEN]) {
    expect((await names(token, [admin.id])).status).toBe(401);
  }
  const own = env.IDENTITY_COMPLAINT_TOKEN;
  const answer = await names(own, [admin.id]);
  expect(answer.status).toBe(200);
  expect(await answer.json()).toEqual({ items: [{ id: admin.id, name: expect.any(String) }] });
  const many = Array.from({ length: 101 }, () => randomUUID());
  expect((await names(own, many)).status).toBe(400);
  const as = { 'content-type': 'application/json', [TOKEN]: own };
  for (const [method, path] of [
    ['POST', '/internal/sessions/introspect'],
    ['GET', `/internal/email-requests/${CITY_A}`],
    ['GET', `/internal/access-requests/${CITY_A}/notice`],
    ['GET', '/api/v1/auth/providers'],
  ] as const) {
    expect(await send(PORTS.identity, method, path, as), path).toBe(401);
  }
});

test('stage1-queue D-08 stage2-threshold-email AC-07 D-02: the units of a city are open to three services', async () => {
  const env = stackEnv();
  const units = (token?: string) =>
    send(PORTS.catalog, 'GET', `/internal/cities/${CITY_A}/units`, token ? { [TOKEN]: token } : {});
  for (const token of [undefined, 'guess', env.CATALOG_GATEWAY_TOKEN, env.CATALOG_MEDIA_TOKEN]) {
    expect(await units(token)).toBe(401);
  }
  const { CATALOG_IDENTITY_TOKEN, CATALOG_COMPLAINT_TOKEN, CATALOG_NOTIFICATION_TOKEN } = env;
  for (const token of [
    ...[CATALOG_IDENTITY_TOKEN, CATALOG_COMPLAINT_TOKEN],
    CATALOG_NOTIFICATION_TOKEN,
  ]) {
    expect(await units(token)).toBe(200);
  }
});

test('stage2-threshold-email AC-07 (the catalog) D-02: the credential of the emails opens the units and nothing else', async () => {
  const token = { [TOKEN]: stackEnv().CATALOG_NOTIFICATION_TOKEN };
  const get = (path: string) => send(PORTS.catalog, 'GET', path, token);
  const inside = `/internal/cities/${CITY_A}`;
  expect(await get(`${inside}/units`)).toBe(200);
  for (const path of [
    ...[`${inside}/structure`, `${inside}/file-limits`],
    `${inside}/submission-rules?categoryId=${CITY_A}&districtId=${CITY_A}`,
    ...CATALOG_PATHS.map((path) => `/api/v1${path.replace('{cityId}', CITY_A)}`),
  ]) {
    expect(await get(path), path).toBe(401);
  }
  for (const outside of [`${inside}/units`, `/api/v1${inside}/units`]) {
    expect(await send(PORTS.gateway, 'GET', outside, token), outside).toBe(404);
  }
});

test('stage2-threshold-email AC-07 (identity) ROLE-02 D-01: only notification-service reads who the controllers of a city are', async () => {
  const env = stackEnv();
  const { IDENTITY_GATEWAY_TOKEN = '', IDENTITY_NOTIFICATION_TOKEN = '' } = process.env;
  const [controller, { visitor: resident }] = await Promise.all([
    member(await rootVisitor(), 'CONTROLLER'),
    signedInResident(),
  ]);
  const cookie = async (visitor: Visitor, name: string) => ({
    cookie: `${name}=${await visitor.cookie(name)}`,
  });
  const sessions = await Promise.all([
    cookie(controller.visitor, '__Host-msrp_staff'),
    cookie(resident, '__Host-msrp_resident'),
  ]);
  const own = { [TOKEN]: IDENTITY_NOTIFICATION_TOKEN };
  const tokens = [
    ...[IDENTITY_GATEWAY_TOKEN, env.IDENTITY_COMPLAINT_TOKEN, env.CATALOG_NOTIFICATION_TOKEN],
    ...[env.COMPLAINT_NOTIFICATION_TOKEN, 'guess'],
  ];
  const list = `/internal/cities/${CITY_A}/controllers`;
  for (const path of [list, `${list}/${controller.id}/contact`]) {
    expect(await send(PORTS.identity, 'GET', path, own), path).toBe(200);
    for (const headers of [{}, INVENTED, ...sessions, ...tokens.map((it) => ({ [TOKEN]: it }))]) {
      expect(await send(PORTS.identity, 'GET', path, headers), path).toBe(401);
    }
    for (const outside of [path, `/api/v1${path}`]) {
      for (const headers of [own, ...sessions]) {
        expect(await send(PORTS.gateway, 'GET', outside, headers), outside).toBe(404);
      }
    }
  }
});

test('stage2-statistics-breakdown AC-07 (its credential only) D-8: analytics-service reads the structure of a city and nothing else', async () => {
  const env = stackEnv();
  const get = (path: string, token?: string) =>
    send(PORTS.catalog, 'GET', path, token ? { [TOKEN]: token } : {});
  const structure = `/internal/cities/${CITY_A}/structure`;
  for (const token of [
    ...[undefined, 'guess', env.CATALOG_GATEWAY_TOKEN, env.CATALOG_IDENTITY_TOKEN],
    ...[env.CATALOG_MEDIA_TOKEN, env.CATALOG_COMPLAINT_TOKEN],
  ]) {
    expect(await get(structure, token)).toBe(401);
  }
  expect(await get(structure, env.CATALOG_ANALYTICS_TOKEN)).toBe(200);
  for (const path of [
    ...['units', 'file-limits', `submission-rules?categoryId=${CITY_A}&districtId=${CITY_A}`].map(
      (name) => `/internal/cities/${CITY_A}/${name}`,
    ),
    ...CATALOG_PATHS.map((path) => `/api/v1${path.replace('{cityId}', CITY_A)}`),
    `/api/v1/admin/cities/${CITY_A}/departments`,
  ]) {
    expect(await get(path, env.CATALOG_ANALYTICS_TOKEN), path).toBe(401);
  }
});

test('AC-NFR-08 ROLE-02: internal addresses are closed', async () => {
  const internal = [
    ['POST', '/internal/sessions/introspect'],
    ['GET', `/internal/email-requests/${CITY_A}`],
    ['GET', `/internal/access-requests/${CITY_A}/notice`],
    ['POST', '/internal/staff/names'],
    ['GET', `/internal/cities/${CITY_A}/controllers`],
    ['GET', `/internal/cities/${CITY_A}/controllers/${CITY_A}/contact`],
    ['GET', `/internal/cities/${CITY_A}/units`, PORTS.catalog],
    ['GET', `/internal/cities/${CITY_A}/file-limits`, PORTS.catalog],
    ['GET', `/internal/cities/${CITY_A}/submission-rules`, PORTS.catalog],
    ['GET', `/internal/cities/${CITY_A}/structure`, PORTS.catalog],
    ['POST', '/internal/media/attachments', PORTS.media],
    ['POST', '/internal/media/releases', PORTS.media],
    ['POST', '/internal/media/query', PORTS.media],
    ['POST', '/internal/media/links', PORTS.media],
    ['GET', `/internal/residents/${CITY_A}/contact`],
    ['GET', `/internal/categories/${CITY_A}/complaints`, PORTS.complaint],
    ['GET', '/internal/events/complaints', PORTS.complaint],
    ['GET', `/internal/complaints/${CITY_A}/recipients`, PORTS.complaint],
    ['GET', `/internal/complaints/${CITY_A}/recipients/${CITY_A}`, PORTS.complaint],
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

test('stage1-emails AC-NFR-02 D-01: only notification-service reads who gets an email', async () => {
  test.setTimeout(120_000);
  const env = stackEnv();
  const { IDENTITY_GATEWAY_TOKEN = '', IDENTITY_NOTIFICATION_TOKEN = '' } = process.env;
  const road = await unitNamed('Road');
  const [executor, { visitor: r1 }, { visitor: r2 }] = await Promise.all([
    member(await rootVisitor(), 'EXECUTOR', { units: [road] }),
    signedInResident(),
    signedInResident(),
  ]);
  const { id } = await submitted(r1, await placeOf(road));
  const comment = note('Repaired');
  const evidence = await resolved(executor, id, comment);
  const [author, stranger] = [await accountId(r1, 'resident'), await accountId(r2, 'resident')];
  remember('resident ID', author, stranger);

  const query = '?event=closed&resolutionNo=1';
  const one = (complaint: string, resident: string) =>
    `/internal/complaints/${complaint}/recipients/${resident}${query}`;
  const list = (complaint: string) => `/internal/complaints/${complaint}/recipients${query}`;
  const contact = (resident: string) => `/internal/residents/${resident}/contact`;
  const calls = { [TOKEN]: env.COMPLAINT_NOTIFICATION_TOKEN };
  const asks = { [TOKEN]: IDENTITY_NOTIFICATION_TOKEN };
  const others = [
    ...[env.IDENTITY_COMPLAINT_TOKEN, env.CATALOG_COMPLAINT_TOKEN, env.CATALOG_MEDIA_TOKEN],
    ...[env.MEDIA_COMPLAINT_TOKEN, 'guess'],
  ];
  for (const [port, path, headers, gatewayToken] of [
    [PORTS.complaint, list(id), calls, env.COMPLAINT_GATEWAY_TOKEN],
    [PORTS.complaint, one(id, author), calls, env.COMPLAINT_GATEWAY_TOKEN],
    [PORTS.identity, contact(author), asks, IDENTITY_GATEWAY_TOKEN],
  ] as const) {
    const answer = await fetch(`http://localhost:${port}${path}`, { headers });
    const text = await answer.text();
    expect(answer.status).toBe(200);
    for (const hidden of [MARKER, comment, evidence]) expect(text).not.toContain(hidden);
    expect(await send(port, 'GET', path)).toBe(401);
    for (const token of [gatewayToken, ...others]) {
      expect(await send(port, 'GET', path, { [TOKEN]: token })).toBe(401);
    }
    for (const outside of [path, `/api/v1${path}`]) {
      expect(await send(PORTS.gateway, 'GET', outside, headers)).toBe(404);
    }
  }

  const complaintStatus = (path: string) => send(PORTS.complaint, 'GET', path, calls);
  expect(await complaintStatus(one(id, stranger))).toBe(410);
  expect(await complaintStatus(list(UNKNOWN))).toBe(410);
  expect(await complaintStatus(one(UNKNOWN, author))).toBe(410);
  await r1.call('DELETE', '/me', undefined, 204);
  expect(await send(PORTS.identity, 'GET', contact(author), asks)).toBe(410);
  await expect.poll(() => complaintStatus(one(id, author)), { timeout: 15_000 }).toBe(410);
});
