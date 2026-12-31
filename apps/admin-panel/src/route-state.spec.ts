import type { AdminCategoryRouting, AdminRoutingRule } from '@msrp/contracts';
import { expect, test } from 'vitest';
import {
  choicesIn,
  countMissing,
  inOrder,
  isMissing,
  marksOf,
  onlyMissing,
} from './route-state.ts';

const text = (en: string) => ({ uk: en, en });
const rule = (
  name: string,
  unit: { department: string; active: boolean } | null,
  isShown = true,
): AdminRoutingRule => ({
  district: { id: name, name: text(name), active: isShown },
  unit: unit && {
    ...{ id: `${unit.department}-${name}`, active: unit.active },
    ...{ departmentId: unit.department, departmentName: text(unit.department) },
    ...{ districtId: name, districtName: text(name) },
  },
});
const category = (id: string, enabled: boolean, rules: AdminRoutingRule[]) =>
  ({ id, name: text(id), enabled, departmentId: 'main', rules }) satisfies AdminCategoryRouting;
const works = { department: 'main', active: true };
const closed = { department: 'main', active: false };
const other = { department: 'other', active: true };

test.each([
  ['a route that works', rule('a', works), []],
  ['no route', rule('a', null), ['missing']],
  ['an inactive unit', rule('a', closed), ['missing']],
  [
    'an inactive unit of another department',
    rule('a', { ...other, active: false }),
    [...['missing', 'differs']],
  ],
  ['another department', rule('a', other), ['differs']],
  ['a hidden district', rule('a', closed, false), ['hidden']],
  ['a hidden district without a route', rule('a', null, false), ['hidden']],
  ['a hidden district and another department', rule('a', other, false), ['hidden', 'differs']],
])('stage1-admin-routes AC-06 AC-07 ADM-06: %s', (_, known, marks) => {
  for (const enabled of [true, false]) {
    expect(marksOf(category('c', enabled, [known]), known)).toEqual(marks);
  }
  expect(isMissing(known)).toBe(marks.includes('missing'));
});

test('stage1-admin-routes AC-06: the number counts enabled categories, the filter shows all', () => {
  const all = [
    category('whole', true, [rule('a', works), rule('b', null, false)]),
    category('enabled', true, [rule('a', null), rule('b', works), rule('c', closed)]),
    category('disabled', false, [rule('a', works), rule('b', null)]),
  ];
  expect(countMissing(all)).toBe(2);
  expect(onlyMissing(all).map(({ id, rules }) => [id, rules.map((it) => it.district.id)])).toEqual([
    ['enabled', ['a', 'c']],
    ['disabled', ['b']],
  ]);
  expect(onlyMissing(all.slice(0, 1))).toEqual([]);
});

test('stage1-admin-routes AC-02: districts by name in the language of the page, hidden ones last', () => {
  const named = (id: string, uk: string, en: string, active = true): AdminRoutingRule => ({
    ...{ district: { id, name: { uk, en }, active }, unit: null },
  });
  const rules = [
    named('west', 'Західний', 'West'),
    named('hidden', 'Верхній', 'Alpha', false),
    named('east', 'Східний', 'East'),
    named('i', 'Іванівський', 'Zed'),
  ];
  const idsIn = (locale: 'uk' | 'en') => inOrder(rules, locale).map((it) => it.district.id);
  expect(idsIn('uk')).toEqual(['west', 'i', 'east', 'hidden']);
  expect(idsIn('en')).toEqual(['east', 'west', 'i', 'hidden']);
});

test('stage1-admin-routes AC-08: choices are the units of the district in the order of departments', () => {
  const department = (id: string) => ({ id, name: text(id), enabled: true, version: 1 });
  const unit = (departmentId: string, districtId: string) => ({
    ...{ id: `${departmentId}-${districtId}`, departmentId, districtId },
    ...{ districtName: { uk: districtId, en: districtId }, districtActive: true },
    overdueThresholdPercent: 20,
  });
  const units = [unit('b', 'west'), unit('a', 'west'), unit('a', 'east'), unit('gone', 'west')];
  const choices = choicesIn('west', units, [department('a'), department('b')]);
  expect(choices.map(({ unitId }) => unitId)).toEqual(['a-west', 'b-west']);
});
