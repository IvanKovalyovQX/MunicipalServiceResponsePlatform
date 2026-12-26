import type { Actor } from '@msrp/service-kit';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { Admin, refusalOf, staffActor, text, type CallOptions } from './admin-support.ts';
import { A, Harness, TOKENS } from './harness.ts';

let h: Harness;
let pl: Admin;
beforeAll(async () => {
  h = await Harness.create();
  const service = await h.instance();
  await h.sync(service);
  pl = new Admin(h, service.url);
});
afterAll(() => h.close());

/** All five, with bodies that would change something. */
async function requests(): Promise<[string, string, unknown?][]> {
  const known = await pl.see('Road surfacing');
  const { id, ...content } = known;
  const departmentId = await pl.department('Repair service');
  const added = { name: text('Лавки', 'Benches'), examples: text('Лавка', 'Bench'), departmentId };
  return [
    ['GET', `/cities/${A}/categories`],
    ['GET', `/cities/${A}/departments`],
    ['POST', `/cities/${A}/categories`, added],
    ['PUT', `/categories/${id}`, { ...content, departmentId, enabled: false }],
    ['DELETE', `/categories/${id}?version=${known.version}`],
  ];
}

const staffOf = (role: 'EXECUTOR' | 'CONTROLLER' | 'PORTAL_ADMIN') =>
  staffActor({ role, cityId: A });
const resident: Actor = {
  ...{ type: 'RESIDENT' as const, accountId: A, emailConfirmed: true, sessionId: A },
  sessionStartedAt: '2026-12-26T00:00:00.000Z',
};
const SIGN_IN = [401, 'UNAUTHENTICATED'];
const NOT_ALLOWED = [403, 'FORBIDDEN'];
const minutesAgo = { now: () => new Date(Date.now() - 120_000) };
const callers: [string, CallOptions, unknown[]][] = [
  ['nobody', { actor: null }, SIGN_IN],
  ['a resident', { actor: resident }, SIGN_IN],
  ['an executor', { actor: staffOf('EXECUTOR') }, NOT_ALLOWED],
  ['a controller', { actor: staffOf('CONTROLLER') }, NOT_ALLOWED],
  ['a portal admin', { actor: staffOf('PORTAL_ADMIN') }, NOT_ALLOWED],
  ['an admin with an assertion for another service', { audience: 'complaint-service' }, SIGN_IN],
  ['an admin with an expired assertion', { clock: minutesAgo }, SIGN_IN],
  ['an admin without a service credential', { token: null }, SIGN_IN],
  ['an admin through complaint-service', { token: TOKENS.complaint }, SIGN_IN],
  ['an admin through identity-service', { token: TOKENS.identity }, SIGN_IN],
];

test.each(callers)('AC-02 ROLE-02: %s changes and reads nothing', async (_, options, refusal) => {
  const before = await h.snapshot();
  for (const [method, path, body] of await requests()) {
    const reply = await pl.call(method, path, body, options);
    expect(refusalOf(reply), `${method} ${path}`).toEqual(refusal);
  }
  expect(await h.snapshot()).toEqual(before);
});

test('AC-02 spec 5.2: the platform admin is let in, and no answer is stored', async () => {
  const statuses = [];
  for (const [method, path, body] of await requests()) {
    const reply = await pl.call(method, path, body);
    expect(reply.cacheControl, path).toBe('no-store');
    statuses.push(reply.status);
  }
  // The version of the last one is stale after the change.
  expect(statuses).toEqual([200, 200, 201, 200, 409]);
});
