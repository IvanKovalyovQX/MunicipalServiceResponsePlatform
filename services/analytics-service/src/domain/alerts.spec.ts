import type { CityStructure } from '@msrp/contracts/internal';
import { expect, test } from 'vitest';
import { changedUnits, isAbove, judgeUnits, unitsAbove } from './alerts.ts';
import { NONE, partsOf, type Pair } from './breakdown.ts';

const counts = {
  ...{ submitted: 0, closed: 0, rejected: 0, onTime: 0, reopened: 0, resolutionMs: 0 },
};
/** `overdue` of `active` complaints that name this district. */
const pair = (
  districtId: string,
  unitId: string | null,
  overdue: number,
  active: number,
): Pair => ({
  ...{ districtId, unitId, active, overdue, current: counts, previous: counts },
});
const part = (id: string, active = true) => ({ id, name: { uk: id, en: id }, active });
const unit = (id: string, departmentId: string, districtId: string, percent = 20) => ({
  ...{ id, departmentId, districtId, overdueThresholdPercent: percent },
});
const city = (roadsInSouth = 20): CityStructure => ({
  districts: [part('N'), part('S'), part('hidden', false)],
  departments: [part('roads'), part('light'), part('parks'), part('gone', false)],
  units: [
    ...[unit('RN', 'roads', 'N'), unit('RS', 'roads', 'S', roadsInSouth)],
    ...[unit('LN', 'light', 'N'), unit('LS', 'light', 'S')],
    ...[unit('PN', 'parks', 'N'), unit('PH', 'parks', 'hidden'), unit('GN', 'gone', 'N')],
  ],
});
/** "Overdue now" of the reference dataset. */
const DATASET = [
  ...[pair('N', 'RN', 0, 1), pair('S', 'RS', 1, 4), pair('N', 'LN', 1, 2), pair('S', 'LS', 0, 2)],
  pair('N', null, 1, 1),
];
const LIGHTING = {
  ...{ districtId: 'N', departmentId: 'light', active: 2, overdue: 1, thresholdPercent: 20 },
};
const ROADS = {
  ...{ districtId: 'S', departmentId: 'roads', active: 4, overdue: 1, thresholdPercent: 20 },
};

test.each([
  ...[[199, 1000, 20, false] as const, [200, 1000, 20, false] as const],
  ...[[201, 1000, 20, true] as const, [1, 5, 20, false] as const, [0, 0, 20, false] as const],
  ...[[0, 3, 20, false] as const, [1, 1, 20, true] as const],
  // Both are shown as 20.0%.
  ...[[2001, 10_000, 20, true] as const, [1996, 10_000, 20, false] as const],
  ...[[99, 100, 99, false] as const, [100, 100, 99, true] as const, [1, 1, 99, true] as const],
  // Not exact as fractions: 0.07 * 100 is more than 7.
  ...[[7, 100, 7, false] as const, [29, 100, 29, false] as const],
])(
  'stage2-overdue-alert AC-01 ANL-05: %i of %i at %i percent is above: %s',
  (overdue, active, threshold, expected) => {
    expect(isAbove({ overdue, active }, threshold)).toBe(expected);
  },
);

test('stage2-overdue-alert AC-02 (one structure) ADM-04 ADM-06: hidden, deleted, unknown and without a department', () => {
  const pairs = [
    // Its complaints name a district that is shown, but the unit is of the hidden one.
    ...[pair('N', 'PH', 1, 2), pair('N', 'GN', 1, 2), pair('N', null, 1, 1)],
    ...[pair('N', 'new', 1, 1), pair('S', 'RS', 1, 4), pair('N', 'RS', 0, 1)],
  ];
  const { breakdown, hasUnknown } = partsOf(pairs, city(), {});
  const above = { active: 2, overdue: 1, thresholdPercent: 20 };
  expect(breakdown?.alerts).toEqual([
    { districtId: 'hidden', departmentId: 'parks', ...above },
    { districtId: 'N', departmentId: 'gone', ...above },
  ]);
  expect(hasUnknown).toBe(true);
  expect(breakdown?.districts.map(({ id }) => id)).toContain('hidden');
  expect(breakdown?.departments.map(({ id }) => id)).toContain('gone');
  // Without the alert the hidden district would not be in the list.
  const quiet = partsOf([pair('N', 'PH', 0, 2)], city(), {}).breakdown;
  expect(quiet?.alerts).toEqual([]);
  expect(quiet?.districts.map(({ id }) => id)).not.toContain('hidden');
  // A unit whose district the structure does not have has no name to show.
  const { districts, ...rest } = city();
  expect(unitsAbove(pairs, { ...rest, districts: districts.slice(0, 2) })).toMatchObject([
    { unitId: 'GN' },
  ]);
});

test('stage2-overdue-alert AC-03 (rule only) ANL-05: units, not departments, by their own thresholds', () => {
  const alertsAt = (threshold: number) => partsOf(DATASET, city(threshold), {}).breakdown?.alerts;
  // Exactly these fields: no ID of a unit.
  expect(alertsAt(20)).toEqual([ROADS, LIGHTING]);
  expect(alertsAt(24)).toEqual([{ ...ROADS, thresholdPercent: 24 }, LIGHTING]);
  expect(alertsAt(25)).toEqual([LIGHTING]);
  // Known inside the service.
  expect(unitsAbove(DATASET, city()).map(({ unitId }) => unitId)).toEqual(['RS', 'LN']);
});

test('stage2-overdue-alert AC-04 (filters only) D-03: a filter changes no alert', () => {
  for (const choice of [
    ...[{}, { districtId: 'N' }, { departmentId: 'parks' }, { departmentId: NONE }],
    { districtId: 'N', departmentId: 'roads' },
  ]) {
    const { breakdown } = partsOf(DATASET, city(), choice);
    expect(breakdown?.alerts, JSON.stringify(choice)).toEqual([ROADS, LIGHTING]);
  }
});

const judged = (pairs: readonly Pair[], structure = city()) =>
  new Map(judgeUnits(pairs, structure).map((unit) => [unit.unitId, unit]));

test('stage2-threshold-state AC-02 (no count) AC-05 (the rule) D-05: every known unit is judged, one without complaints too', () => {
  const pairs = [
    ...[pair('N', 'PH', 1, 2), pair('N', 'GN', 1, 2), pair('N', null, 1, 1)],
    ...[pair('N', 'new', 1, 1), pair('S', 'RS', 1, 4), pair('N', 'RS', 0, 1)],
  ];
  const units = judged(pairs);
  expect([...units.keys()]).toEqual(['RN', 'RS', 'LN', 'LS', 'PN', 'PH', 'GN']);
  expect(units.get('RN')).toEqual({
    ...{ unitId: 'RN', districtId: 'N', departmentId: 'roads', active: 0, overdue: 0 },
    ...{ thresholdPercent: 20, isExceeded: false },
  });
  // 1 of 4 in one district and 0 of 1 in the other: together not above 20%.
  expect(units.get('RS')).toMatchObject({ active: 5, overdue: 1, isExceeded: false });
  expect([...units.values()].filter((it) => it.isExceeded).map((it) => it.unitId)).toEqual([
    ...['PH', 'GN'],
  ]);
  const { districts, departments, ...rest } = city();
  const withoutDistrict = judged(pairs, { ...rest, departments, districts: districts.slice(0, 2) });
  expect([withoutDistrict.has('PH'), withoutDistrict.has('GN')]).toEqual([false, true]);
  const withoutDepartment = judged(pairs, {
    ...{ ...rest, districts, departments: departments.slice(0, 3) },
  });
  expect([withoutDepartment.has('PH'), withoutDepartment.has('GN')]).toEqual([true, false]);
});

test.each([
  ['not remembered', 'above', false, [1, 4], true],
  ['above', 'above', true, [2, 4], undefined],
  ['above', 'normal', true, [0, 3], false],
  ['not remembered', 'normal', false, [0, 3], undefined],
] as const)(
  'stage2-threshold-state AC-01 AC-02 (the transitions) D-03: %s, then %s',
  (_before, _now, isRemembered, [overdue, active], expected) => {
    const exceeded = new Set(isRemembered ? ['RS', 'elsewhere'] : ['elsewhere']);
    const changed = changedUnits(judgeUnits([pair('S', 'RS', overdue, active)], city()), exceeded);
    expect(changed.map(({ unitId, isExceeded }) => [unitId, isExceeded])).toEqual(
      expected === undefined ? [] : [['RS', expected]],
    );
  },
);
