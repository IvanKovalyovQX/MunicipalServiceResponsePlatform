import { expect, test } from 'vitest';
import { assign } from './roles.ts';

const units = ['u1', 'u2'];

test('AC-40 ROLE-03: an executor needs units, all from one city', () => {
  const executor = { role: 'EXECUTOR', cityId: 'a' } as const;
  expect(assign({ ...executor, unitIds: [] }, units)).toBe('UNIT_REQUIRED');
  expect(assign({ ...executor, unitIds: ['u1', 'other-city'] }, units)).toBe('UNIT_NOT_IN_CITY');
  expect(assign({ ...executor, unitIds: ['u1', 'u2'] }, units)).toMatchObject({ unitIds: units });
  expect(assign({ ...executor, unitIds: ['u1', 'u1'] }, units)).toMatchObject({ unitIds: ['u1'] });
});

test.each(['CONTROLLER', 'PORTAL_ADMIN'] as const)(
  'ROLE-01: %s has a city and no units',
  (role) => {
    expect(assign({ role, cityId: 'a', unitIds: ['u1'] }, units)).toEqual({
      role,
      cityId: 'a',
      unitIds: [],
    });
    expect(assign({ role, cityId: null, unitIds: [] }, units)).toBe('CITY_REQUIRED');
  },
);

test('AC-39 DF-16: a platform admin has no city', () => {
  expect(assign({ role: 'PLATFORM_ADMIN', cityId: 'a', unitIds: ['u1'] }, units)).toEqual({
    role: 'PLATFORM_ADMIN',
    cityId: null,
    unitIds: [],
  });
});
