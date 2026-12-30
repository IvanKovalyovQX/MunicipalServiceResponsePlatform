import type { AnalyticsFigures, AnalyticsSummary, City } from '@msrp/contracts';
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

export const january: AnalyticsSummary = {
  ...{ cityId: CITY, timezone: 'Europe/Kyiv', today: '2026-03-30', firstDay: '2024-02-29' },
  period: { id: '2026-01', from: '2026-01-01', to: '2026-01-31', isUnfinished: false },
  previousPeriod: { id: '2025-12', from: '2025-12-01', to: '2025-12-31' },
  current: figures([3, 3, 1, 1, 0, 6_652_829]),
  previous: figures([3, 3, 1, 3, 2, 1_425_599]),
  overdueNow: { active: 10, overdue: 3 },
  ...{ upToDateAt: '2026-03-30T12:00:00.000Z', isLate: false, history: 'COMPLETE' },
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
};
/** A city where nobody has complained yet. */
export const withoutComplaints: AnalyticsSummary = {
  ...{ ...march, firstDay: null, overdueNow: { active: 0, overdue: 0 } },
  current: figures([0, 0, 0, 0, 0, 0]),
  previous: figures([0, 0, 0, 0, 0, 0]),
};
