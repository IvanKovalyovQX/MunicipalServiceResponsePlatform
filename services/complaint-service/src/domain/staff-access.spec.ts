import { describe, expect, test } from 'vitest';
import type { StaffRole } from './complaint.ts';
import { complaint, EXECUTOR } from './fixtures.ts';
import {
  allowedActions,
  canModerate,
  canSee,
  coversWork,
  type StaffAccess,
} from './staff-access.ts';

const staff = (role: StaffRole, over: object = {}) => ({
  ...EXECUTOR,
  ...{ role, cityId: role === 'PLATFORM_ADMIN' ? null : 'city' },
  unitIds: role === 'EXECUTOR' ? ['unit'] : [],
  ...over,
});
const UNROUTED = complaint('OPEN', { unitId: null });

describe('AC-03, AC-06, ROLE-02: who sees a complaint', () => {
  test.each<[string, ReturnType<typeof staff>, boolean, boolean]>([
    ['an executor of the unit', staff('EXECUTOR'), true, false],
    ['an executor of another unit', staff('EXECUTOR', { unitIds: ['unit-2'] }), false, false],
    ['an executor without units', staff('EXECUTOR', { unitIds: [] }), false, false],
    ['a unit ID in another city', staff('EXECUTOR', { cityId: 'city-2' }), false, false],
    ['a controller', staff('CONTROLLER'), true, true],
    ['a controller of another city', staff('CONTROLLER', { cityId: 'city-2' }), false, false],
    ['a portal admin', staff('PORTAL_ADMIN'), true, true],
    ['a portal admin without a city', staff('PORTAL_ADMIN', { cityId: null }), false, false],
    ['a platform admin', staff('PLATFORM_ADMIN'), true, true],
  ])('%s', (_name, person, routed, unrouted) => {
    expect(canSee(person, complaint('OPEN'))).toBe(routed);
    expect(canSee(person, UNROUTED)).toBe(unrouted);
  });
});

test('AC-53, ROLE-05: what each person can do', () => {
  const open = complaint('OPEN');
  const mine = complaint('IN_PROGRESS');
  const colleagues = complaint('IN_PROGRESS', { assigneeId: 'other' });
  expect(allowedActions(staff('EXECUTOR'), open)).toEqual(['take', 'transfer', 'reject']);
  expect(allowedActions(staff('EXECUTOR'), mine)).toEqual([
    ...['release', 'transfer', 'reject', 'close'],
  ]);
  expect(allowedActions(staff('EXECUTOR'), colleagues)).toEqual([]);
  expect(allowedActions(staff('EXECUTOR'), UNROUTED)).toEqual([]);
  expect(allowedActions(staff('PORTAL_ADMIN'), open)).toEqual(['transfer', 'reject']);
  expect(allowedActions(staff('PORTAL_ADMIN'), UNROUTED)).toEqual(['transfer', 'reject']);
  expect(allowedActions(staff('PORTAL_ADMIN'), colleagues)).toEqual([
    ...['release', 'transfer', 'reject'],
  ]);
  for (const role of ['CONTROLLER', 'PLATFORM_ADMIN'] as const) {
    for (const it of [open, mine, colleagues]) expect(allowedActions(staff(role), it)).toEqual([]);
  }
  for (const status of ['CLOSED', 'REJECTED'] as const) {
    for (const role of ['EXECUTOR', 'PORTAL_ADMIN'] as const) {
      expect(allowedActions(staff(role), complaint(status))).toEqual([]);
    }
  }
});

describe('AC-39, AC-40, STF-06: whether a person keeps a complaint after a change', () => {
  const access: StaffAccess = {
    ...{ staffId: 'executor', revision: 2, active: true, role: 'EXECUTOR', cityId: 'city' },
    unitIds: ['unit', 'unit-2'],
  };
  test.each<[string, Partial<StaffAccess>, boolean]>([
    ['nothing that matters', {}, true],
    ['another unit was removed', { unitIds: ['unit'] }, true],
    ['the unit was removed', { unitIds: ['unit-2'] }, false],
    ['blocked', { active: false }, false],
    ['another role', { role: 'CONTROLLER' }, false],
    ['a role that sees the whole city', { role: 'PORTAL_ADMIN' }, false],
    ['another city', { cityId: 'city-2' }, false],
  ])('%s', (_name, change, keeps) => {
    expect(coversWork({ ...access, ...change }, complaint('IN_PROGRESS'))).toBe(keeps);
  });
});

test('stage1-moderation AC-39 D-06: only the portal admin of the city moderates', () => {
  const admin = staff('PORTAL_ADMIN');
  for (const status of ['OPEN', 'IN_PROGRESS', 'CLOSED'] as const) {
    expect(canModerate(admin, complaint(status))).toBe(true);
  }
  expect(canModerate(admin, UNROUTED)).toBe(true);
  expect(canModerate(admin, complaint('REJECTED'))).toBe(false);
  expect(canModerate(staff('PORTAL_ADMIN', { cityId: 'city-2' }), complaint('OPEN'))).toBe(false);
  for (const role of ['EXECUTOR', 'CONTROLLER', 'PLATFORM_ADMIN'] as const) {
    expect(canModerate(staff(role), complaint('OPEN'))).toBe(false);
  }
});
