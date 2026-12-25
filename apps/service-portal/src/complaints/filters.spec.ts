import type { StaffRole } from '@msrp/contracts';
import { expect, test } from 'vitest';
import { areDaysWrong, needsCity, readFilters, toQuery, withFilter } from './filters.ts';

const ID = '00000000-0000-4000-8000-00000000000a';
const read = (query: string, role: StaffRole = 'EXECUTOR', isUnrouted = false) =>
  readFilters(new URLSearchParams(query), role, isUnrouted);

test('AC-50 PRT-01: the address and the filters say the same', () => {
  const query = `status=CLOSED&categoryId=${ID}&from=2026-12-01&to=2026-12-31&priority=true&mine=true`;
  const filters = read(query);
  expect(filters).not.toBeNull();
  expect(toQuery(filters ?? {})).toBe(query);
  expect(read('')).toEqual({});
  expect(read('status=active')).toEqual({});
});

test.each([
  'status=DONE',
  'status=OPEN&status=CLOSED',
  'categoryId=roads',
  'from=2026-02-30',
  'from=1.12.2026',
  'priority=yes',
  'mine=false',
  `cityId=${ID}`,
])('AC-51: "%s" is not a filter of an executor', (query) => {
  expect(read(query)).toBeNull();
});

test('AC-51 DF-05: filters depend on the role and the list', () => {
  expect(read('mine=true', 'PORTAL_ADMIN')).toBeNull();
  expect(read(`unitId=${ID}`, 'PORTAL_ADMIN')).toEqual({ unitId: ID });
  expect(read(`unitId=${ID}`, 'PORTAL_ADMIN', true)).toBeNull();
  // A platform admin has no city of their own.
  expect(read('from=2026-12-01', 'PLATFORM_ADMIN')).toBeNull();
  expect(read(`cityId=${ID}&from=2026-12-01`, 'PLATFORM_ADMIN')).not.toBeNull();
  expect(read('status=OPEN&priority=true', 'PLATFORM_ADMIN')).not.toBeNull();
  expect(needsCity({}, 'PLATFORM_ADMIN')).toBe(true);
  expect(needsCity({ cityId: ID }, 'PLATFORM_ADMIN')).toBe(false);
  expect(needsCity({}, 'PORTAL_ADMIN')).toBe(false);
});

test('DF-05: another city starts without what belongs to the first one', () => {
  const filters = { status: 'OPEN', cityId: ID, unitId: ID, districtId: ID, from: '2026-12-01' };
  expect(withFilter(filters, 'cityId', 'other')).toEqual({ status: 'OPEN', cityId: 'other' });
  expect(withFilter({ status: 'OPEN', mine: 'true' }, 'status', '')).toEqual({ mine: 'true' });
});

test('spec 4.8: the first day must not be after the last', () => {
  expect(areDaysWrong({ from: '2026-12-02', to: '2026-12-01' })).toBe(true);
  expect(areDaysWrong({ from: '2026-12-01', to: '2026-12-01' })).toBe(false);
  expect(areDaysWrong({ from: '2026-12-02' })).toBe(false);
});
