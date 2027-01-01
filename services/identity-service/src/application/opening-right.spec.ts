import type { StaffRole } from '@msrp/contracts';
import { systemClock } from '@msrp/service-kit';
import { expect, test } from 'vitest';
import { AccessRequests } from './access-requests.ts';
import type { Context } from './context.ts';
import { StaffAdministration } from './staff-administration.ts';

const CITY = 'aaaaaaaa-0000-4000-8000-000000000001';
const ADMIN = 'bbbbbbbb-0000-4000-8000-000000000001';
const PERSON = 'cccccccc-0000-4000-8000-000000000001';
const actor = { type: 'STAFF', accountId: ADMIN, role: 'PLATFORM_ADMIN' } as never;
const info = { ip: '127.0.0.1', correlationId: 'test' };

const rowOf = (id: string, role: StaffRole) => ({
  person: { id, status: 'ACTIVE' },
  scope: { role, cityId: role === 'PLATFORM_ADMIN' ? null : CITY, unitId: null },
});
/** Answers the questions in their order. Anything that writes is noted. */
function database(answers: readonly unknown[][]) {
  const left = [...answers];
  const written: string[] = [];
  const chain: unknown = new Proxy(() => undefined, {
    get: (_target, name) =>
      name === 'then'
        ? (resolve: (rows: unknown) => void) => resolve(left.shift() ?? [])
        : () => chain,
  });
  const conn = {
    select: () => chain,
    execute: () => Promise.resolve({ rows: [] }),
    ...Object.fromEntries(
      ['insert', 'update', 'delete'].map((name) => [
        name,
        () => {
          written.push(name);
          return chain;
        },
      ]),
    ),
    transaction: (work: (tx: unknown) => Promise<unknown>): Promise<unknown> => work(conn),
  };
  return { db: conn, written, left };
}
const contextWith = (db: unknown) =>
  ({
    ...{ db, clock: systemClock },
    geo: { city: () => Promise.resolve(null), isWaiting: () => Promise.resolve(true) },
    catalog: { units: () => Promise.resolve([]) },
  }) as unknown as Context;

test('stage3-new-city-staff AC-02 (after the reading) STF-03 D-02: who became the portal admin of the city meanwhile does not change a role', async () => {
  const before = [rowOf(ADMIN, 'PLATFORM_ADMIN')];
  const target = [rowOf(PERSON, 'CONTROLLER')];
  const now = [rowOf(ADMIN, 'PORTAL_ADMIN')];
  const { db, written, left } = database([before, target, now, [], target]);
  const administration = new StaffAdministration(contextWith(db));
  const change = administration.changeRole(actor, PERSON, { role: 'CONTROLLER' }, info);
  await expect(change).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });
  expect([written, left]).toEqual([[], []]);
});

test('stage3-new-city-staff AC-02 (after the reading) STF-03 D-02: nor approves a request', async () => {
  const request = { id: PERSON, email: 'a@example.test', role: 'CONTROLLER', cityId: CITY };
  const pending = [{ ...request, unitIds: [], status: 'PENDING' }];
  const before = [rowOf(ADMIN, 'PLATFORM_ADMIN')];
  const { db, written, left } = database([before, pending, [rowOf(ADMIN, 'PORTAL_ADMIN')]]);
  const decision = new AccessRequests(contextWith(db)).decide(
    ...([actor, PERSON, { decision: 'APPROVE' }, info] as const),
  );
  await expect(decision).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' });
  expect([written, left]).toEqual([[], []]);
});
