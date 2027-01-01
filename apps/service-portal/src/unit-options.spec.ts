import type { AdminDepartment, AdminUnit, StaffUnit, Unit } from '@msrp/contracts';
import { expect, test } from 'vitest';
import {
  canSaveUnits,
  linesOf,
  onlyOffered,
  ownUnits,
  unitOptions,
  unitsBeforeOpening,
} from './unit-options.ts';

const name = (text: string) => ({ uk: text, en: text });
const unit = (id: string): Unit => ({ id, districtId: 'd', name: name(id) });
const held = (id: string, state: StaffUnit['state'] = 'ACTIVE'): StaffUnit => ({
  ...unit(id),
  state,
});
const unknown = (id: string): StaffUnit => ({ id, state: 'INACTIVE' });
const ready = (...ids: string[]) => ({ status: 'ready', data: ids.map(unit) }) as const;
const executor = (...unitIds: string[]) => ({ role: 'EXECUTOR', cityId: 'city', unitIds }) as const;

test('AC-18 AC-25 DF-15: lines of a person are marked, and several unknown ones numbered', () => {
  expect(linesOf([held('a'), held('b', 'INACTIVE'), unknown('x')])).toEqual([
    { id: 'a', name: name('a'), inactive: false },
    { id: 'b', name: name('b'), inactive: true },
    { id: 'x', name: undefined, inactive: true },
  ]);
  expect(linesOf([unknown('x'), held('a'), unknown('y')])?.map(({ number }) => number)).toEqual([
    1,
    undefined,
    2,
  ]);
});

test('AC-26 DF-10: one unchecked unit makes the whole list unknown', () => {
  expect(linesOf([held('a'), { id: 'b', state: 'UNCHECKED' }])).toBeNull();
  expect(linesOf([])).toEqual([]);
});

test('AC-19 AC-22 D-02: a form offers the active units and every unit of the person', () => {
  const own = [held('c', 'INACTIVE'), held('a'), unknown('y'), unknown('x')];
  expect(unitOptions([unit('b'), unit('a')], own, 'uk')).toEqual([
    { id: 'a', name: name('a'), inactive: false },
    { id: 'b', name: name('b'), inactive: false },
    { id: 'c', name: name('c'), inactive: true },
    { id: 'y', inactive: true, number: 1 },
    { id: 'x', inactive: true, number: 2 },
  ]);
});

test('AC-24: the newer list decides whether a unit is active', () => {
  expect(unitOptions([], [held('a')], 'uk')).toMatchObject([{ id: 'a', inactive: true }]);
  expect(unitOptions([unit('a')], [held('a', 'INACTIVE')], 'uk')).toMatchObject([
    { id: 'a', inactive: false },
  ]);
});

test('AC-20 DF-11: after it was removed and saved, an inactive unit is not offered', () => {
  expect(unitOptions([unit('a')], [held('a')], 'uk').map(({ id }) => id)).toEqual(['a']);
});

test('AC-22 DF-12: units of a person count only for their own city', () => {
  const holder = { city: { id: 'city' }, units: [held('a')] };
  expect(ownUnits(holder, 'city')).toEqual([held('a')]);
  expect(ownUnits(holder, 'other')).toEqual([]);
  expect(ownUnits({ ...holder, city: null }, '')).toEqual([]);
  expect(ownUnits(undefined, 'city')).toEqual([]);
});

test('AC-22 AC-24: only what has a checkbox is selected', () => {
  const own = [held('old', 'INACTIVE')];
  expect(onlyOffered(executor('a', 'gone', 'old'), ready('a'), own).unitIds).toEqual(['a', 'old']);
  // Nothing is dropped before the list is known.
  expect(onlyOffered(executor('a'), { status: 'loading' }, []).unitIds).toEqual(['a']);
});

test('AC-26 DF-10: an executor is saved only when every unit is known', () => {
  const failed = { status: 'error', error: null, retry: () => undefined } as const;
  expect(canSaveUnits('EXECUTOR', ready('a'), [held('b', 'INACTIVE')])).toBe(true);
  expect(canSaveUnits('EXECUTOR', ready('a'), [{ id: 'b', state: 'UNCHECKED' }])).toBe(false);
  for (const units of [failed, { status: 'loading' } as const]) {
    expect(canSaveUnits('EXECUTOR', units, [])).toBe(false);
    expect(canSaveUnits('CONTROLLER', units, [])).toBe(true);
  }
  expect(canSaveUnits('EXECUTOR', undefined, [])).toBe(true);
});

test('stage3-new-city-staff AC-09 (the names only) ADM-01 D-01: units before the opening are named as after it, without those of hidden districts', () => {
  const roads: AdminDepartment = {
    ...{ id: 'roads', name: { uk: 'Дороги', en: 'Roads' } },
    ...{ enabled: true, version: 1 },
  };
  const at = (id: string, districtActive: boolean, departmentId = 'roads'): AdminUnit => ({
    ...{ id, districtActive, departmentId, districtId: 'north', overdueThresholdPercent: 20 },
    districtName: { uk: 'Північ', en: 'North' },
  });
  const units = [at('a', true), at('hidden', false), at('unnamed', true, 'deleted')];
  expect(unitsBeforeOpening(units, [roads])).toEqual([
    { id: 'a', districtId: 'north', name: { uk: 'Дороги, Північ', en: 'Roads, North' } },
  ]);
});
