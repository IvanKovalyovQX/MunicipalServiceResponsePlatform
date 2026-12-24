import { expect, test } from 'vitest';
import { assignmentOf, checkAssignment, EMPTY_ASSIGNMENT, toRoleRequest } from './assignment.ts';

const CITY = 'city-a';

test('AC-32 STF-01: role, city and units of an executor are required', () => {
  expect(checkAssignment(EMPTY_ASSIGNMENT, true)).toEqual({ role: 'REQUIRED', cityId: 'REQUIRED' });
  expect(checkAssignment({ role: 'EXECUTOR', cityId: CITY, unitIds: [] }, true)).toEqual({
    unitIds: 'REQUIRED',
  });
  expect(checkAssignment({ role: 'CONTROLLER', cityId: CITY, unitIds: [] }, true)).toEqual({});
});

test('AC-39 DF-16: a platform admin is approved without a city', () => {
  const admin = { role: 'PLATFORM_ADMIN', cityId: CITY, unitIds: ['u1'] } as const;
  expect(checkAssignment({ ...admin, cityId: '' }, false)).toEqual({});
  expect(toRoleRequest(admin)).toEqual({ role: 'PLATFORM_ADMIN' });
});

test('AC-58 D-04: units are sent only for an executor', () => {
  const value = { cityId: CITY, unitIds: ['u1', 'u2'] };
  expect(toRoleRequest({ ...value, role: 'EXECUTOR' })).toEqual({ role: 'EXECUTOR', ...value });
  expect(toRoleRequest({ ...value, role: 'CONTROLLER' })).toEqual({
    role: 'CONTROLLER',
    cityId: CITY,
  });
});

test('starts editing from the current values', () => {
  const name = { uk: 'Назва', en: 'Name' };
  const units = [{ id: 'u1', state: 'ACTIVE', districtId: 'd1', name } as const];
  expect(assignmentOf({ role: 'EXECUTOR', city: { id: CITY, name }, units })).toEqual({
    role: 'EXECUTOR',
    cityId: CITY,
    unitIds: ['u1'],
  });
  expect(assignmentOf({ role: 'PLATFORM_ADMIN', city: null, units: [] }).cityId).toBe('');
});
