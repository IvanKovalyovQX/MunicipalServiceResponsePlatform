import type { Actor } from '@msrp/service-kit';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { Admin, GREEN, refusalOf, staffActor, text, type CallOptions } from './admin-support.ts';
import { A, Harness, TOKENS, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
let pl: Admin;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  await h.sync(service);
  pl = new Admin(h, service.url);
});
afterAll(() => h.close());

/** All four, with bodies that would change something. */
async function requests(): Promise<[string, string, unknown?][]> {
  const { body } = await pl.departments(A, '?limit=100');
  // Nothing uses the last one, so it could be deleted.
  const last = (body.items as { id: string; version: number }[]).at(-1);
  if (!last) throw new Error('No department');
  return [
    ['GET', `/cities/${A}/departments`],
    ['POST', `/cities/${A}/departments`, { name: text('Служба парків', 'Parks service') }],
    ['PUT', `/departments/${last.id}`, { name: text('Інша', 'Other'), version: last.version }],
    ['DELETE', `/departments/${last.id}?version=${last.version}`],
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
const callers: [string, CallOptions, unknown[]][] = [
  ['nobody', { actor: null }, SIGN_IN],
  ['a resident', { actor: resident }, SIGN_IN],
  ['an executor', { actor: staffOf('EXECUTOR') }, NOT_ALLOWED],
  ['a controller', { actor: staffOf('CONTROLLER') }, NOT_ALLOWED],
  ['a portal admin', { actor: staffOf('PORTAL_ADMIN') }, NOT_ALLOWED],
  ['an admin with an assertion for another service', { audience: 'complaint-service' }, SIGN_IN],
  ['an admin without a service credential', { token: null }, SIGN_IN],
  ['an admin through identity-service', { token: TOKENS.identity }, SIGN_IN],
];

test.each(callers)(
  'stage1-admin-departments AC-01 ROLE-02: %s changes and reads nothing',
  async (_, options, refusal) => {
    // Refused after the first time, when it is there.
    await pl.postDepartment({ name: GREEN });
    const before = await h.snapshot();
    for (const [method, path, body] of await requests()) {
      const reply = await pl.call(method, path, body, options);
      expect(refusalOf(reply), `${method} ${path}`).toEqual(refusal);
    }
    expect(await h.snapshot()).toEqual(before);
  },
);

test('stage1-admin-departments AC-01 spec 5.2: the platform admin is let in, and no answer is stored', async () => {
  const wanted = [200, 201, 200, 204];
  for (const [index, status] of wanted.entries()) {
    const [method = '', path = '', body] = (await requests())[index] ?? [];
    const reply = await pl.call(method, path, body);
    expect([reply.status, reply.cacheControl], path).toEqual([status, 'no-store']);
  }
});
