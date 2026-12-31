import type { AnalyticsFigures, AnalyticsPart } from '@msrp/contracts';
import type { CityStructure } from '@msrp/contracts/internal';
import { expect, test } from 'vitest';
import { NONE, partsOf, strangersIn, wholeCity, type Pair } from './breakdown.ts';

type Row = [submitted: number, closed: number, rejected: number, onTime: number, ms: number];
const counts = ([submitted, closed, rejected, onTime, resolutionMs]: Row) => ({
  ...{ submitted, closed, rejected, onTime, reopened: 0, resolutionMs },
});
const ZERO: Row = [0, 0, 0, 0, 0];
const pair = (
  districtId: string,
  unitId: string | null,
  now: Row,
  overdue = 0,
  active = 0,
): Pair => ({
  ...{ districtId, unitId, current: counts(now), previous: counts(ZERO), active, overdue },
});
const name = (text: string) => ({ uk: text, en: text });
const part = (id: string, active = true) => ({ id, name: name(id), active });
const structure: CityStructure = {
  districts: [part('N'), part('S'), part('hidden', false)],
  departments: [part('roads'), part('light'), part('parks'), part('gone', false)],
  units: [
    { id: 'RN', departmentId: 'roads', districtId: 'N', overdueThresholdPercent: 20 },
    { id: 'RS', departmentId: 'roads', districtId: 'S', overdueThresholdPercent: 20 },
    { id: 'LN', departmentId: 'light', districtId: 'N', overdueThresholdPercent: 20 },
    { id: 'LS', departmentId: 'light', districtId: 'S', overdueThresholdPercent: 20 },
    { id: 'GN', departmentId: 'gone', districtId: 'N', overdueThresholdPercent: 20 },
  ],
};
/** January 2026 of the reference dataset, with "Overdue now". */
const JANUARY = [
  pair('N', 'RN', [1, 1, 0, 0, 1_209_630_000], 0, 1),
  pair('S', 'RS', [1, 1, 1, 1, 604_799_000], 1, 4),
  pair('N', 'LN', [1, 0, 0, 0, 0], 1, 2),
  pair('S', 'LS', [0, 1, 0, 0, 4_838_400_000], 0, 2),
  pair('N', null, ZERO, 1, 1),
];
const row = ({ submitted, closed, rejected, onTime, resolutionSeconds }: AnalyticsFigures) => [
  ...[submitted, closed, rejected, onTime, resolutionSeconds],
];
const rows = (parts: readonly AnalyticsPart[] = []) =>
  Object.fromEntries(
    parts.map(({ id, current, overdueNow: { overdue, active } }) => [
      id,
      [...row(current), overdue, active],
    ]),
  );

test('stage2-statistics-breakdown AC-01 AC-02 (grouping only): parts of the city, alone and together', () => {
  const whole = partsOf(JANUARY, structure, {});
  expect(rows(whole.breakdown?.districts)).toEqual({
    N: [2, 1, 0, 0, 1_209_630, 2, 4],
    S: [1, 2, 1, 1, 5_443_199, 1, 6],
  });
  expect(rows(whole.breakdown?.departments)).toEqual({
    roads: [2, 2, 1, 1, 1_814_429, 1, 5],
    light: [1, 1, 0, 0, 4_838_400, 1, 4],
    parks: [0, 0, 0, 0, 0, 0, 0],
    none: [0, 0, 0, 0, 0, 1, 1],
  });
  expect(row(whole.current)).toEqual([3, 3, 1, 1, 6_652_829]);
  expect({ ...whole, breakdown: null }).toEqual(wholeCity(JANUARY));

  const north = partsOf(JANUARY, structure, { districtId: 'N' });
  expect(row(north.current)).toEqual([2, 1, 0, 0, 1_209_630]);
  // The own list is not narrowed, the other one is.
  expect(north.breakdown?.districts).toEqual(whole.breakdown?.districts);
  expect(rows(north.breakdown?.departments)).toMatchObject({
    ...{ roads: [1, 1, 0, 0, 1_209_630, 0, 1], light: [1, 0, 0, 0, 0, 1, 2] },
  });
  const both = partsOf(JANUARY, structure, { districtId: 'S', departmentId: 'roads' });
  expect(row(both.current)).toEqual([1, 1, 1, 1, 604_799]);
  expect(both.overdueNow).toEqual({ active: 4, overdue: 1 });
  expect(rows(both.breakdown?.districts)).toEqual({
    ...{ N: [1, 1, 0, 0, 1_209_630, 0, 1], S: [1, 1, 1, 1, 604_799, 1, 4] },
  });
  const none = partsOf(JANUARY, structure, { departmentId: NONE });
  expect(none.overdueNow).toEqual({ active: 1, overdue: 1 });
});

test('stage2-statistics-breakdown AC-05 (which rows only): inactive with data, unknown apart from none', () => {
  const ids = (pairs: Pair[], choice = {}) => {
    const { breakdown, hasUnknown } = partsOf(pairs, structure, choice);
    const { districts = [], departments = [] } = breakdown ?? {};
    return [districts.map(({ id }) => id), departments.map(({ id }) => id), hasUnknown];
  };
  const active = [['N', 'S'], ['roads', 'light', 'parks', 'none'], false];
  expect(ids([])).toEqual(active);
  // Something of any time, although every figure of the period is 0.
  expect(ids([pair('hidden', 'GN', ZERO)])).toEqual([
    ...[['N', 'S', 'hidden'], ['roads', 'light', 'parks', 'gone', 'none'], false],
  ]);
  // The choice stays in its list.
  expect(ids([], { departmentId: 'gone' })[1]).toContain('gone');

  const strange = [pair('N', null, [1, 0, 0, 0, 0]), pair('X', 'new', [2, 0, 0, 0, 0])];
  expect(ids(strange)).toEqual([
    ...[['N', 'S', 'unknown'], ['roads', 'light', 'parks', 'unknown', 'none'], true],
  ]);
  const { breakdown, current } = partsOf(strange, structure, {});
  expect(rows(breakdown?.departments)).toMatchObject({
    ...{ unknown: [2, 0, 0, 0, 0, 0, 0], none: [1, 0, 0, 0, 0, 0, 0] },
  });
  expect(current.submitted).toBe(3);
  expect(breakdown?.departments.at(-1)).toMatchObject({ id: 'none', name: null, isActive: null });
  expect(strangersIn({ districtId: 'X', departmentId: 'unknown' }, structure)).toEqual([
    ...['districtId', 'departmentId'],
  ]);
  expect(strangersIn({ districtId: 'hidden', departmentId: NONE }, structure)).toEqual([]);
});

test('stage2-statistics-breakdown spec 4.4: times are added before they are rounded', () => {
  const pairs = [pair('N', 'RN', [0, 1, 0, 0, 400]), pair('N', 'LN', [0, 1, 0, 0, 400])];
  const { current, breakdown } = partsOf(pairs, structure, {});
  expect(current.resolutionSeconds).toBe(1);
  expect(breakdown?.departments.map((it) => it.current.resolutionSeconds)).toEqual([0, 0, 0, 0]);
});
