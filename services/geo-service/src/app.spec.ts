import 'reflect-metadata';
import { generateKeyPairSync } from 'node:crypto';
import { request } from 'node:http';
import { gzipSync } from 'node:zlib';
import type { StaffRole } from '@msrp/contracts';
import { ASSERTION_HEADER, SERVICE_TOKEN_HEADER, signAssertion } from '@msrp/service-kit';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { createGeoApp, type GeoAppOptions } from './app.ts';

const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const DRAFT = `/api/v1/admin/cities/${CITY}/boundary-draft`;
const clock = { now: () => new Date('2027-01-01T10:00:00Z') };
const keys = generateKeyPairSync('ed25519');
const facts = {
  ...{ cityId: CITY, releaseId: null, districts: [], version: 0, base: null },
  ...{ savedBy: null, savedAt: null, draft: [] },
};
const view = { facts, base: 'ab'.repeat(32), state: 'NONE', problems: null, edited: [] };
let saves = 0;

let app: Awaited<ReturnType<typeof createGeoApp>>;
let base: string;
beforeAll(async () => {
  app = await createGeoApp({
    boundaryDrafts: {
      save: () => {
        saves++;
        return Promise.resolve(view);
      },
    },
    access: {
      ...{ gatewayToken: 'g', assertionKey: keys.publicKey, clock },
      callerTokens: { analytics: 'a', identity: 'i', complaint: 'c', catalog: 'k' },
    },
  } as unknown as GeoAppOptions);
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
});
afterAll(() => app.close());
beforeEach(() => {
  saves = 0;
});

const headersOf = (role: StaffRole = 'PLATFORM_ADMIN') => ({
  [SERVICE_TOKEN_HEADER]: 'g',
  'content-type': 'application/json',
  [ASSERTION_HEADER]: signAssertion(
    {
      ...{ accountId: 'staff-1', sessionId: 's', sessionStartedAt: clock.now().toISOString() },
      ...{ type: 'STAFF', role, cityId: null, unitIds: [] },
    },
    ...(['geo-service', keys.privateKey, clock] as const),
  ),
});
const send = (
  body: string | Uint8Array<ArrayBuffer>,
  headers: Record<string, string> = headersOf(),
  { path = DRAFT, method = 'PUT' } = {},
) => fetch(base + path, { method, headers, body }).then((res) => res.status);
/** A good body of exactly this many bytes. */
const sized = (bytes: number) => {
  const body = JSON.stringify({ version: 0, base: 'ab'.repeat(32), districts: [] });
  return body.padEnd(bytes, ' ');
};

test('stage3-boundary-drafts AC-NFR-02 (geo-service only) D-09: only a saved draft may be large', async () => {
  const zipped = (bytes: number) => new Uint8Array(gzipSync(sized(bytes)));
  const packed = { ...headersOf(), 'content-encoding': 'gzip' };
  expect(await send(sized(150_000))).toBe(200);
  expect(await send(sized(262_144))).toBe(200);
  expect(await send(zipped(262_144), packed)).toBe(200);
  expect(saves).toBe(3);
  expect(await send(sized(262_145))).toBe(413);
  expect(await send(zipped(262_145), packed)).toBe(413);

  const large = sized(110_000);
  for (const other of [
    { path: `/api/v1/admin/cities/${CITY}` },
    { path: `/api/v1/admin/cities/${CITY}/boundary-draft/x` },
    { path: `/api/v1/admin/cities?next=${DRAFT}`, method: 'POST' },
    { method: 'POST' },
  ]) {
    expect(await send(large, headersOf(), other), JSON.stringify(other)).toBe(413);
  }
  expect(saves).toBe(3);
});

/** The status that comes back before a byte of the body was sent. */
const beforeBody = (headers: Record<string, string>, path = DRAFT) =>
  new Promise<number | undefined>((resolve, reject) => {
    const req = request(base + path, {
      method: 'PUT',
      headers: { ...headers, 'content-length': '200000' },
    });
    req.on('response', (res) => {
      resolve(res.statusCode);
      req.destroy();
    });
    req.on('error', reject);
    req.flushHeaders();
  });

test('stage3-boundary-drafts AC-NFR-02 AC-01 (geo-service only) ADM-11 D-07: nobody else gets a large body read', async () => {
  const nameless = { ...headersOf(), [ASSERTION_HEADER]: '' };
  const direct = { ...headersOf(), [SERVICE_TOKEN_HEADER]: 'guess' };
  for (const [headers, status] of [
    ...[[nameless, 401] as const, [direct, 401] as const, [headersOf('EXECUTOR'), 403] as const],
    ...[[headersOf('CONTROLLER'), 403] as const, [headersOf('PORTAL_ADMIN'), 403] as const],
  ]) {
    expect(await beforeBody(headers)).toBe(status);
    expect(await send('{"broken', headers)).toBe(status);
  }
  expect(saves).toBe(0);
});

test('stage3-boundary-drafts AC-NFR-03 (geo-service only) NFR-06 G-5: no body ends in a server error', async () => {
  const deep = (levels: number) => '['.repeat(levels) + ']'.repeat(levels);
  const nested = `{"version":0,"base":"${'ab'.repeat(32)}","districts":[{"districtId":"${CITY}","outline":{"type":"MultiPolygon","coordinates":${deep(100_000)}}}]}`;
  for (const body of ['{"broken', '', '5', deep(100_000), nested]) {
    expect(await send(body), body.slice(0, 20)).toBe(400);
  }
  expect(await send(sized(200), { ...headersOf(), 'content-type': 'text/plain' })).toBe(400);
  expect(await send(sized(200), { ...headersOf(), 'content-encoding': 'x' })).toBe(415);
  expect(saves).toBe(0);
});

test('stage3-boundary-page AC-NFR-03 (geo-service only) D-12 NFR-06 G-9: no spelling of the address gets a body read before the role is known', async () => {
  const spellings = [
    ...[`${DRAFT}/`, DRAFT.replace('boundary-draft', 'Boundary-Draft'), DRAFT.toUpperCase()],
  ].flatMap((path) => [path, `${path}?x=1`]);
  const nameless = { ...headersOf(), [ASSERTION_HEADER]: '' };
  for (const path of spellings) {
    for (const [headers, status] of [
      [nameless, 401],
      [headersOf('EXECUTOR'), 403],
    ] as const) {
      expect(await beforeBody(headers, path), path).toBe(status);
      expect(await send('{"broken', headers, { path }), path).toBe(status);
    }
    expect(saves).toBe(0);
    expect(await send(sized(150_000), headersOf(), { path }), path).toBe(200);
    expect(await send(sized(262_145), headersOf(), { path }), path).toBe(413);
    expect(saves).toBe(1);
    saves = 0;
  }
  for (const path of [`${DRAFT}//`, `${DRAFT}/x`, `${DRAFT}s`]) {
    expect(await send(sized(110_000), headersOf(), { path }), path).toBe(413);
  }
});
