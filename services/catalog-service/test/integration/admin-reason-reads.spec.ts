import type { Actor } from '@msrp/service-kit';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { Admin, PRIVATE, refusalOf, staffActor, text, type CallOptions } from './admin-support.ts';
import { A, B, Harness, TOKENS, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
let pl: Admin;
beforeEach(async () => {
  h = await Harness.create();
  service = await h.instance();
  await h.sync(service);
  pl = new Admin(h, service.url);
});
afterEach(() => h.close());

const UNKNOWN = '00000000-0000-4000-8000-000000000000';
const namesOf = (items: unknown) =>
  (items as { name: { en: string } }[]).map(({ name }) => name.en);
const INITIAL_NAMES = [
  ...['Spam', 'Not a municipal problem', 'Duplicate', 'Insufficient information'],
];

test('stage1-admin-reasons AC-01 AC-02 ADM-08: the admin sees every reason in order, with no code, and the public list gains no field', async () => {
  await pl.changedReason('Duplicate', { enabled: false });
  await pl.addedReason();
  const { status, body, cacheControl } = await pl.reasons();
  expect([status, cacheControl, body.nextCursor]).toEqual([200, 'no-store', null]);
  const items = body.items as Record<string, unknown>[];
  expect(namesOf(items)).toEqual([...INITIAL_NAMES, 'Private property']);
  for (const item of items) {
    expect(Object.keys(item).toSorted()).toEqual(['enabled', 'id', 'name', 'version']);
  }
  expect(items.map(({ enabled }) => enabled)).toEqual([true, true, false, true, true]);
  expect(items.map(({ version }) => version)).toEqual([1, 1, 2, 1, 1]);

  const shown = (await service.reasons()).body.items ?? [];
  expect(namesOf(shown)).toEqual(namesOf(items.filter(({ enabled }) => enabled)));
  for (const item of shown) expect(Object.keys(item).toSorted()).toEqual(['code', 'name']);
});

test('stage1-admin-reasons AC-02 spec 5.2: cursor and limit give every reason once, in order', async () => {
  await pl.addedReason();
  const seen: string[] = [];
  let query = '?limit=2';
  for (let pages = 1; ; pages += 1) {
    const { body } = await pl.reasons(A, query);
    seen.push(...namesOf(body.items));
    if (body.nextCursor === null) {
      expect(pages).toBe(3);
      break;
    }
    query = `?limit=2&cursor=${body.nextCursor as string}`;
  }
  expect(seen).toEqual([...INITIAL_NAMES, 'Private property']);
  const unknown = Buffer.from(UNKNOWN).toString('base64url');
  for (const wrong of [`?cursor=${unknown}`, '?limit=0', '?cursor=x']) {
    expect(refusalOf(await pl.reasons(A, wrong)), wrong).toEqual([400, 'VALIDATION_FAILED']);
  }
});

test('stage1-admin-reasons AC-01 D-11: a switched-off city has no admin operations and keeps its public list', async () => {
  const spam = await pl.seeReason('Spam', B);
  const before = await service.reasons(B);
  expect(before.body.items).toHaveLength(4);
  const calls = [
    (cityId: string) => pl.reasons(cityId),
    (cityId: string) => pl.postReason({ name: PRIVATE }, cityId),
  ];
  const refusals = async (cityId: string) =>
    (await Promise.all(calls.map((call) => call(cityId)))).map(refusalOf);
  const NOT_FOUND = [404, 'NOT_FOUND'];
  const change = { name: PRIVATE, enabled: true, version: 1 };
  await h.rows('UPDATE city SET published = false WHERE id = $1', [B]);
  const rows = await h.snapshot();
  for (const cityId of [UNKNOWN, B]) expect(await refusals(cityId)).toEqual([NOT_FOUND, NOT_FOUND]);
  for (const id of [UNKNOWN, spam.id]) {
    expect(refusalOf(await pl.putReason(id, change))).toEqual(NOT_FOUND);
  }
  expect(await h.snapshot()).toEqual(rows);
  expect(await service.reasons(B)).toEqual(before);

  await h.rows('UPDATE city SET published = true, synced_at = NULL WHERE id = $1', [B]);
  const NOT_READY = [503, 'SERVICE_UNAVAILABLE'];
  expect(await refusals(B)).toEqual([NOT_READY, NOT_READY]);
  expect(refusalOf(await pl.putReason(spam.id, change))).toEqual(NOT_READY);
  await h.rows('UPDATE city SET synced_at = now() WHERE id = $1', [B]);
  expect((await pl.putReason(spam.id, change)).status).toBe(200);
});

const staffOf = (role: 'EXECUTOR' | 'CONTROLLER' | 'PORTAL_ADMIN') =>
  staffActor({ role, cityId: A });
const resident: Actor = {
  ...{ type: 'RESIDENT' as const, accountId: A, emailConfirmed: true, sessionId: A },
  sessionStartedAt: '2026-12-26T00:00:00.000Z',
};
const SIGN_IN = [401, 'UNAUTHENTICATED'];
const NOT_ALLOWED = [403, 'FORBIDDEN'];
const callers: [string, CallOptions, unknown[]][] = [
  ['nobody', { actor: null }, SIGN_IN],
  ['a resident', { actor: resident }, SIGN_IN],
  ['an executor', { actor: staffOf('EXECUTOR') }, NOT_ALLOWED],
  ['a controller', { actor: staffOf('CONTROLLER') }, NOT_ALLOWED],
  ['a portal admin', { actor: staffOf('PORTAL_ADMIN') }, NOT_ALLOWED],
  ['an admin with an assertion for another service', { audience: 'complaint-service' }, SIGN_IN],
  ['an admin without a service credential', { token: null }, SIGN_IN],
  ['an admin through complaint-service', { token: TOKENS.complaint }, SIGN_IN],
];
test('stage1-admin-reasons AC-01 ROLE-02: nobody but a signed platform admin, at catalog-service too', async () => {
  const { id, version } = await pl.seeReason('Duplicate');
  const requests: [string, string, unknown?][] = [
    ['GET', `/cities/${A}/rejection-reasons`],
    ['POST', `/cities/${A}/rejection-reasons`, { name: PRIVATE }],
    ['PUT', `/rejection-reasons/${id}`, { name: text('Інша', 'Other'), enabled: true, version }],
  ];
  const before = await h.snapshot();
  for (const [who, options, refusal] of callers) {
    for (const [method, path, body] of requests) {
      const reply = await pl.call(method, path, body, options);
      expect(refusalOf(reply), `${who}: ${method} ${path}`).toEqual(refusal);
    }
  }
  expect(await h.snapshot()).toEqual(before);
  // The same requests are good ones.
  for (const [index, [method, path, body]] of requests.entries()) {
    const reply = await pl.call(method, path, body);
    expect([reply.status, reply.cacheControl]).toEqual([[200, 201, 200][index], 'no-store']);
  }
});
