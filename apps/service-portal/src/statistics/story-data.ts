import type {
  AnalyticsAlert,
  AnalyticsFigures,
  AnalyticsPart,
  AnalyticsSummary,
  City,
} from '@msrp/contracts';
import { cityA, cityB } from '../story-kit.tsx';

/** Invented answers of the server, for stories only. The figures are typed from AC-01 and AC-08. */
export const CITY = 'aaaaaaaa-0000-4000-8000-00000000000a';
export const OTHER_CITY = 'bbbbbbbb-0000-4000-8000-00000000000b';
export const CITIES: City[] = [
  { ...cityA, id: CITY },
  { ...cityB, id: OTHER_CITY },
];

type Row = readonly [number, number, number, number, number, number];
const figures = ([submitted, closed, rejected, onTime, reopened, seconds]: Row) =>
  ({
    ...{ submitted, closed, rejected, onTime, reopened },
    resolutionSeconds: seconds,
  }) satisfies AnalyticsFigures;

export const NORTH = 'd0000000-0000-4000-8000-000000000001';
export const SOUTH = 'd0000000-0000-4000-8000-000000000002';
export const ROADS = 'e0000000-0000-4000-8000-000000000001';
export const LIGHTING = 'e0000000-0000-4000-8000-000000000002';
export const PARKS = 'e0000000-0000-4000-8000-000000000003';
export const OLD_SNOW = 'e0000000-0000-4000-8000-000000000004';
const SNOW = 'e0000000-0000-4000-8000-000000000005';
export const EAST = 'd0000000-0000-4000-8000-000000000003';
const NAMES: Record<string, { uk: string; en: string }> = {
  [NORTH]: { uk: 'Північний', en: 'North' },
  [SOUTH]: { uk: 'Південний', en: 'South' },
  [EAST]: { uk: 'Східний', en: 'East' },
  [ROADS]: { uk: 'Дороги', en: 'Roads' },
  [LIGHTING]: { uk: 'Освітлення', en: 'Lighting' },
  [PARKS]: { uk: 'Парки', en: 'Parks' },
  [OLD_SNOW]: { uk: 'Сніг', en: 'Snow' },
  [SNOW]: { uk: 'Сніг', en: 'Snow' },
};
export const ZEROS: Row = [0, 0, 0, 0, 0, 0];
export const part = (
  id: string,
  row: Row = ZEROS,
  [overdue, active]: readonly [number, number] = [0, 0],
  isActive = true,
): AnalyticsPart => {
  const name = NAMES[id] ?? null;
  return {
    ...{ id, name, isActive: name && isActive },
    ...{ current: figures(row), overdueNow: { active, overdue } },
  };
};

type Counts = readonly [overdue: number, active: number];
export const alert = (
  ...[departmentId, districtId, [overdue, active]]: [string, string, Counts]
): AnalyticsAlert => ({ districtId, departmentId, active, overdue, thresholdPercent: 20 });
/** Of the whole city, so the same under every filter. */
const alerts = [alert(ROADS, SOUTH, [1, 4]), alert(LIGHTING, NORTH, [1, 2])];

/** Figures of `2026-01`, from AC-01. */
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
      part(PARKS),
    ],
    alerts,
  },
  ...{ upToDateAt: '2026-03-30T12:00:00.000Z', isLate: false, history: 'COMPLETE' },
};
/** January in North, and in North with Roads, from AC-02 and the reference dataset. */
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
      part(PARKS),
    ],
    alerts,
  },
};
export const roadsInNorth: AnalyticsSummary = {
  ...inNorth,
  current: figures([1, 1, 0, 0, 0, 1_209_630]),
  previous: figures([1, 2, 0, 2, 1, 432_000]),
  overdueNow: { active: 1, overdue: 0 },
  breakdown: {
    districts: [
      part(NORTH, [1, 1, 0, 0, 0, 1_209_630], [0, 1]),
      part(SOUTH, [1, 1, 1, 1, 0, 604_799], [1, 4]),
    ],
    departments: inNorth.breakdown?.departments ?? [],
    alerts,
  },
};
/** Every kind of row (AC-05), in no order at all. */
export const special: AnalyticsSummary = {
  ...january,
  breakdown: {
    districts: [
      part('unknown', [1, 0, 0, 0, 0, 0], [0, 1]),
      part(SOUTH, [1, 2, 1, 1, 0, 5_443_199], [1, 6], false),
      part(NORTH, [1, 1, 0, 0, 0, 1_209_630], [2, 3]),
    ],
    departments: [
      part('none', ZEROS, [1, 1]),
      part('unknown', [1, 0, 0, 0, 0, 0], [0, 1]),
      part(OLD_SNOW, [1, 0, 0, 0, 0, 0], [0, 1], false),
      part(SNOW),
      part(ROADS, [1, 3, 1, 1, 0, 6_652_829], [2, 7]),
    ],
    alerts: [],
  },
};
/** The period before has submissions of nobody and no resolution. */
export const thirdQuarter: AnalyticsSummary = {
  ...january,
  period: { id: '2025-Q3', from: '2025-07-01', to: '2025-09-30', isUnfinished: false },
  previousPeriod: { id: '2025-Q2', from: '2025-04-01', to: '2025-06-30' },
  current: figures([1, 1, 0, 0, 1, 4_881_599]),
  previous: figures([0, 0, 0, 0, 0, 0]),
};
export const march: AnalyticsSummary = {
  ...january,
  period: { id: '2026-03', from: '2026-03-01', to: '2026-03-30', isUnfinished: true },
  previousPeriod: { id: '2026-02', from: '2026-02-01', to: '2026-02-28' },
  current: figures([8, 1, 0, 0, 1, 4_320_000]),
  previous: figures([3, 1, 1, 1, 0, 216_001]),
};
export const preparing: AnalyticsSummary = {
  ...march,
  ...{ firstDay: null, current: null, previous: null, overdueNow: null, history: 'PREPARING' },
  breakdown: null,
};
/** A city where nobody has complained yet. */
export const withoutComplaints: AnalyticsSummary = {
  ...{ ...march, firstDay: null, overdueNow: { active: 0, overdue: 0 } },
  breakdown: {
    ...{ districts: [part(NORTH), part(SOUTH)], departments: [part(ROADS), part('none')] },
    alerts: [],
  },
  current: figures([0, 0, 0, 0, 0, 0]),
  previous: figures([0, 0, 0, 0, 0, 0]),
};
