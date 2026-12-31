import type { AnalyticsFigures, AnalyticsPart, AnalyticsSummary } from '@msrp/contracts';
import { createI18n, type Locale } from '@msrp/i18n';
import type { ReportInput } from './report.ts';

/** Answers for the unit tests, typed by hand from the reference dataset (test plan 2.1). */
export type Row = readonly [
  ...[submitted: number, closed: number, rejected: number],
  ...[onTime: number, reopened: number, seconds: number],
];
export const figures = ([submitted, closed, rejected, onTime, reopened, seconds]: Row) =>
  ({
    ...{ submitted, closed, rejected, onTime, reopened },
    resolutionSeconds: seconds,
  }) satisfies AnalyticsFigures;
export const ZEROS: Row = [0, 0, 0, 0, 0, 0];

export const CITY = 'aaaaaaaa-0000-4000-8000-00000000000a';
export const NORTH = 'd0000000-0000-4000-8000-000000000001';
export const SOUTH = 'd0000000-0000-4000-8000-000000000002';
export const ROADS = 'e0000000-0000-4000-8000-000000000001';
export const LIGHTING = 'e0000000-0000-4000-8000-000000000002';
export const PARKS = 'e0000000-0000-4000-8000-000000000003';
const NAMES: Record<string, { uk: string; en: string }> = {
  [NORTH]: { uk: 'Північний', en: 'North' },
  [SOUTH]: { uk: 'Південний', en: 'South' },
  [ROADS]: { uk: 'Дороги', en: 'Roads' },
  [LIGHTING]: { uk: 'Освітлення', en: 'Lighting' },
  [PARKS]: { uk: 'Парки', en: 'Parks' },
};
export const part = (
  id: string,
  row: Row,
  [overdue, active]: readonly [number, number],
): AnalyticsPart => {
  const name = NAMES[id] ?? null;
  return {
    ...{ id, name, isActive: name && true },
    ...{ current: figures(row), overdueNow: { active, overdue } },
  };
};
/** A part with a name that somebody typed. */
export const named = (id: string, en: string, isActive = true): AnalyticsPart => ({
  ...part(id, ZEROS, [0, 0]),
  ...{ name: { uk: en, en }, isActive },
});

export const january: AnalyticsSummary = {
  ...{ cityId: CITY, timezone: 'Europe/Kyiv', today: '2026-03-30', firstDay: '2024-02-29' },
  period: { id: '2026-01', from: '2026-01-01', to: '2026-01-31', isUnfinished: false },
  previousPeriod: { id: '2025-12', from: '2025-12-01', to: '2025-12-31' },
  current: figures([3, 3, 1, 1, 0, 6_652_829]),
  previous: figures([3, 3, 1, 3, 2, 1_425_599]),
  overdueNow: { active: 10, overdue: 3 },
  breakdown: {
    districts: [
      part(NORTH, [2, 1, 0, 0, 0, 1_209_630], [2, 4]),
      part(SOUTH, [1, 2, 1, 1, 0, 5_443_199], [1, 6]),
    ],
    departments: [
      part('none', ZEROS, [1, 1]),
      part(ROADS, [2, 2, 1, 1, 0, 1_814_429], [1, 5]),
      part(LIGHTING, [1, 1, 0, 0, 0, 4_838_400], [1, 4]),
      part(PARKS, ZEROS, [0, 0]),
    ],
    alerts: [
      { districtId: SOUTH, departmentId: ROADS, active: 4, overdue: 1, thresholdPercent: 20 },
      { districtId: NORTH, departmentId: LIGHTING, active: 2, overdue: 1, thresholdPercent: 20 },
    ],
  },
  ...{ upToDateAt: '2026-03-30T12:00:00.000Z', isLate: false, history: 'COMPLETE' },
};
export const inNorth: AnalyticsSummary = {
  ...january,
  current: figures([2, 1, 0, 0, 0, 1_209_630]),
  previous: figures([2, 2, 1, 2, 1, 432_000]),
  overdueNow: { active: 4, overdue: 2 },
  breakdown: {
    districts: january.breakdown?.districts ?? [],
    departments: [
      part('none', ZEROS, [1, 1]),
      part(ROADS, [1, 1, 0, 0, 0, 1_209_630], [0, 1]),
      part(LIGHTING, [1, 0, 0, 0, 0, 0], [1, 2]),
      part(PARKS, ZEROS, [0, 0]),
    ],
    alerts: january.breakdown?.alerts ?? [],
  },
};
export const roadsInNorth: AnalyticsSummary = {
  ...inNorth,
  current: figures([1, 1, 0, 0, 0, 1_209_630]),
  previous: figures([1, 2, 0, 2, 1, 432_000]),
  overdueNow: { active: 1, overdue: 0 },
};
export const thirdQuarter: AnalyticsSummary = {
  ...january,
  period: { id: '2025-Q3', from: '2025-07-01', to: '2025-09-30', isUnfinished: false },
  previousPeriod: { id: '2025-Q2', from: '2025-04-01', to: '2025-06-30' },
  current: figures([1, 1, 0, 0, 1, 4_881_599]),
  previous: figures(ZEROS),
};
export const march: AnalyticsSummary = {
  ...january,
  period: { id: '2026-03', from: '2026-03-01', to: '2026-03-30', isUnfinished: true },
  previousPeriod: { id: '2026-02', from: '2026-02-01', to: '2026-02-28' },
};

export const inputOf = (
  summary: AnalyticsSummary,
  locale: Locale = 'en',
  more: Partial<ReportInput> = {},
): ReportInput => ({
  ...{ summary, locale, choice: {}, isRefreshFailed: false },
  cityName: { uk: 'Київ', en: 'Kyiv' },
  createdAt: new Date('2026-03-30T12:05:00Z'),
  t: createI18n(locale).t,
  ...more,
});

const SPACES = /[\u00a0\u202f]/g;
/** `Intl` writes no-break spaces in some versions. They are plain ones here. */
export const plain = (text: string) => text.replaceAll(SPACES, ' ');

/** January with other departments, for reports of several pages. */
export const withDepartments = (names: readonly string[]): AnalyticsSummary => ({
  ...january,
  breakdown: {
    districts: january.breakdown?.districts ?? [],
    departments: names.map((name, index) =>
      named(`e0000000-0000-4000-8000-${String(index).padStart(12, '0')}`, name),
    ),
    alerts: [],
  },
});
/** `Department 01`, `Department 02` and so on. */
export const numbered = (count: number, name = 'Department') =>
  Array.from({ length: count }, (_, index) => `${name} ${String(index + 1).padStart(3, '0')}`);

/** The names of AC-06, and some of the test plan. */
export const hostile: AnalyticsSummary = {
  ...january,
  breakdown: {
    districts: [named(NORTH, 'A & <B>')],
    departments: [
      named('e0000000-0000-4000-8000-000000000011', '=1+1;"x"'),
      named('e0000000-0000-4000-8000-000000000012', '+48'),
      named('e0000000-0000-4000-8000-000000000013', '@home'),
      named('e0000000-0000-4000-8000-000000000014', '-Snow', false),
      named('e0000000-0000-4000-8000-000000000015', 'odd\uFFFEname'),
      named('e0000000-0000-4000-8000-000000000016', '\tTab'),
      named('e0000000-0000-4000-8000-000000000017', 'a=1'),
      named('e0000000-0000-4000-8000-000000000018', 'a_x0041_b'),
      named('e0000000-0000-4000-8000-000000000019', 'low\u0001'),
    ],
    alerts: [],
  },
};
export const hostileInput = inputOf(hostile, 'en', { cityName: { uk: '=Kyiv', en: '=Kyiv' } });
