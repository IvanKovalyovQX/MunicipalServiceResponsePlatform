import type { AnalyticsSummary } from '@msrp/contracts';
import {
  CITY,
  figures,
  LIGHTING,
  NORTH,
  PARKS,
  part,
  ROADS,
  SOUTH,
  ZEROS,
} from '../export/report-fixtures.ts';
import type { Dataset } from './dataset.ts';

/** For the tests: the answers that the server gives for the reference dataset. */
export const DISTRICTS = { North: NORTH, South: SOUTH } as const;
export const DEPARTMENTS = {
  ...{ Roads: ROADS, Lighting: LIGHTING, Parks: PARKS },
  'No department': 'none',
} as const;
export type District = keyof typeof DISTRICTS;
export type Department = keyof typeof DEPARTMENTS;
export interface Filter {
  readonly district?: District;
  readonly department?: Department;
}

const Q1_AND_YEAR = 'Q1 2026 and year 2026';
/** `name` is the period in the document. `figures` is its table: one of them serves two periods. */
export const PERIODS = {
  '2026-01': {
    name: 'January 2026',
    figures: 'January 2026',
    isUnfinished: false,
    days: ['2026-01-01', '2026-01-31'],
    before: ['2025-12', '2025-12-01', '2025-12-31'],
  },
  '2025-Q4': {
    name: 'Q4 2025',
    figures: 'Q4 2025',
    isUnfinished: false,
    days: ['2025-10-01', '2025-12-31'],
    before: ['2025-Q3', '2025-07-01', '2025-09-30'],
  },
  '2025': {
    name: 'Year 2025',
    figures: 'Year 2025',
    isUnfinished: false,
    days: ['2025-01-01', '2025-12-31'],
    before: ['2024', '2024-01-01', '2024-12-31'],
  },
  '2026-03': {
    name: 'March 2026',
    figures: 'March 2026',
    isUnfinished: true,
    days: ['2026-03-01', '2026-03-30'],
    before: ['2026-02', '2026-02-01', '2026-02-28'],
  },
  '2026-Q1': {
    name: 'Q1 2026',
    figures: Q1_AND_YEAR,
    isUnfinished: true,
    days: ['2026-01-01', '2026-03-30'],
    before: ['2025-Q4', '2025-10-01', '2025-12-28'],
  },
  '2026': {
    name: 'Year 2026',
    figures: Q1_AND_YEAR,
    isUnfinished: true,
    days: ['2026-01-01', '2026-03-30'],
    before: ['2025', '2025-01-01', '2025-03-30'],
  },
} as const;
export type PeriodId = keyof typeof PERIODS;
export const PERIOD_IDS = Object.keys(PERIODS) as PeriodId[];
/** Of these the document has the rows of a district by department (O-1). */
export const WITH_PAIRS = ['2026-01', '2026-03'] as const satisfies PeriodId[];

/** The name of a scope in the document. */
export const scopeOf = ({ district, department }: Filter) =>
  [district, department].filter(Boolean).join(', ') || 'City';

export function answerFor(dataset: Dataset, id: PeriodId, filter: Filter = {}): AnalyticsSummary {
  const { name, figures: title, days, before, isUnfinished } = PERIODS[id];
  const scope = scopeOf(filter);
  const [overdue, active] = dataset.overdue(scope);
  const partOf = (own: string, at: Filter) =>
    part(own, dataset.figures(title, scopeOf(at)), dataset.overdue(scopeOf(at)));
  // A list is narrowed by the other filter only.
  const { district, department } = filter;
  const districts = Object.entries(DISTRICTS).map(([it, own]) =>
    partOf(own, { district: it as District, ...(department && { department }) }),
  );
  const departments = Object.entries(DEPARTMENTS).map(([it, own]) =>
    partOf(own, { department: it as Department, ...(district && { district }) }),
  );
  // The document has no period before for a pair (O-2). Nothing compares these zeros.
  const previous = district && department ? ZEROS : dataset.figures(dataset.before(name), scope);
  return {
    ...{ cityId: CITY, timezone: 'Europe/Kyiv', today: '2026-03-30', firstDay: '2024-02-29' },
    period: { id, from: days[0], to: days[1], isUnfinished },
    previousPeriod: { id: before[0], from: before[1], to: before[2] },
    current: figures(dataset.figures(title, scope)),
    previous: figures(previous),
    overdueNow: { active, overdue },
    breakdown: { districts, departments, alerts: [] },
    ...{ upToDateAt: '2026-03-30T12:00:00.000Z', isLate: false, history: 'COMPLETE' },
  };
}
export const choiceOf = ({ district, department }: Filter) => ({
  ...(district && { districtId: DISTRICTS[district] }),
  ...(department && { departmentId: DEPARTMENTS[department] }),
});
