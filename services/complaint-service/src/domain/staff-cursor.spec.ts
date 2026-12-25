import { expect, test } from 'vitest';
import { EXECUTOR } from './fixtures.ts';
import type { StaffMember } from './staff-access.ts';
import { moderationScope, staffListScope, type StaffFilters } from './staff-cursor.ts';

const ex1: StaffMember = { ...EXECUTOR, cityId: 'city', unitIds: ['u1', 'u2'] };
const filters: StaffFilters = { status: 'active', categoryId: 'k', mine: true };
const scope = staffListScope(ex1, filters);

test('AC-09 PRT-01: the same list has the same scope, however it is written', () => {
  expect(staffListScope({ ...ex1, unitIds: ['u2', 'u1'] }, filters)).toBe(scope);
  const other = { mine: true, categoryId: 'k', districtId: undefined, status: 'active' } as const;
  expect(staffListScope(ex1, other)).toBe(scope);
  // A new revision alone shows the same complaints.
  expect(staffListScope({ ...ex1, revision: 9 }, filters)).toBe(scope);
});

test.each<[string, Partial<StaffMember>, Partial<StaffFilters>]>([
  ['person', { id: 'other' }, {}],
  ['role', { role: 'CONTROLLER' }, {}],
  ['city', { cityId: 'other' }, {}],
  ['units', { unitIds: ['u1'] }, {}],
  ['status', {}, { status: 'OPEN' }],
  ['category', {}, { categoryId: 'other' }],
  ['one filter more', {}, { priority: false }],
  ['one filter less', {}, { mine: undefined }],
])('AC-09 PRT-01: another %s is another list', (_name, person, more) => {
  expect(staffListScope({ ...ex1, ...person }, { ...filters, ...more })).not.toBe(scope);
});

test('stage1-moderation AC-03 DF-1: the waiting list is one of a person in a city', () => {
  const own = moderationScope(ex1);
  expect(moderationScope({ ...ex1, revision: 9 })).toBe(own);
  for (const over of [{ id: 'other' }, { cityId: 'other' }]) {
    expect(moderationScope({ ...ex1, ...over })).not.toBe(own);
  }
});
