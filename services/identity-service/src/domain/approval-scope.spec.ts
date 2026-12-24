import type { StaffRole } from '@msrp/contracts';
import { expect, test } from 'vitest';
import { canManage, isApprover, STAFF_ROLES } from './roles.ts';

const A = 'city-a';
const B = 'city-b';
const cells = STAFF_ROLES.flatMap((actor) =>
  STAFF_ROLES.flatMap((target) => [A, B].map((city) => [actor, target, city] as const)),
);

/** The whole table of D-04 and DF-15, written as the rule from the specification. */
const allowed = (actor: StaffRole, target: StaffRole, city: string) =>
  actor === 'PLATFORM_ADMIN' ||
  (actor === 'PORTAL_ADMIN' && city === A && ['EXECUTOR', 'CONTROLLER'].includes(target));

test.each(cells)('STF-03 D-04: %s of city A manages %s in %s', (actor, target, city) => {
  const approver = { id: 'x', role: actor, cityId: actor === 'PLATFORM_ADMIN' ? null : A };
  const cityId = target === 'PLATFORM_ADMIN' ? null : city;
  expect(canManage(approver, { role: target, cityId })).toBe(allowed(actor, target, city));
});

test('a portal admin without a city manages nobody', () => {
  const broken = { id: 'x', role: 'PORTAL_ADMIN', cityId: null } as const;
  expect(canManage(broken, { role: 'EXECUTOR', cityId: null })).toBe(false);
});

test('ROLE-01: only the two admin roles approve', () => {
  expect(STAFF_ROLES.filter(isApprover)).toEqual(['PORTAL_ADMIN', 'PLATFORM_ADMIN']);
});
