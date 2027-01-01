import type { CityFilters, CityUnit } from '@msrp/contracts/internal';
import { expect, test, vi } from 'vitest';
import type { StaffMember } from '../domain/staff-access.ts';
import { OutageError } from './ports.ts';
import { StaffReads, type StaffReadsOptions } from './staff-reads.ts';

const CITY = 'city-d';
const name = { uk: 'Назва', en: 'Name' };
const unit = (id: string): CityUnit => ({ id, districtId: 'd1', name, active: true });
const filters: CityFilters = {
  categories: [
    { id: 'k1', name, enabled: true },
    { id: 'k2', name, enabled: false },
  ],
  districts: [
    { id: 'd1', name },
    { id: 'd2', name },
  ],
};
const person = (role: StaffMember['role'], unitIds: string[] = []): StaffMember => ({
  ...{ type: 'STAFF', id: 'staff', role, cityId: CITY, unitIds, revision: 1 },
});
function readsWith(over: Partial<StaffReadsOptions['catalog']> = {}) {
  const catalog = {
    units: () => Promise.resolve([unit('u1'), unit('u2')]),
    filters: () => Promise.resolve(filters),
    ...over,
  };
  return new StaffReads({ catalog } as unknown as StaffReadsOptions);
}

test('stage3-disabled-city AC-05 (the answer only) STF-03 E-03: an executor filters by own units and by every category and district', async () => {
  const own = await readsWith().units(person('EXECUTOR', ['u2']), CITY);
  expect(own).toEqual({ items: [unit('u2')], ...filters });
  for (const role of ['CONTROLLER', 'PORTAL_ADMIN', 'PLATFORM_ADMIN'] as const) {
    const all = await readsWith().units(person(role), CITY);
    expect(all, role).toEqual({ items: [unit('u1'), unit('u2')], ...filters });
  }
});

test('stage3-disabled-city AC-05 (the answer only): a city that the catalog does not know has nothing to filter by', async () => {
  const none = { units: () => Promise.resolve(null), filters: () => Promise.resolve(null) };
  const answer = await readsWith(none).units(person('PLATFORM_ADMIN'), CITY);
  expect(answer).toEqual({ items: [], categories: [], districts: [] });
});

test('stage3-disabled-city AC-05 (502 only) O-4: one failed read fails the whole answer', async () => {
  vi.spyOn(console, 'error').mockReturnValue(undefined);
  const down = () => Promise.reject(new OutageError('catalog'));
  for (const over of [{ units: down }, { filters: down }]) {
    const answer = readsWith(over).units(person('CONTROLLER'), CITY);
    await expect(answer).rejects.toMatchObject({ status: 502, code: 'UPSTREAM_UNAVAILABLE' });
  }
});
