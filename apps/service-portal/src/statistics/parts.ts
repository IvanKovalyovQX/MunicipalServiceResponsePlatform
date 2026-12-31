import type { AnalyticsFigures, AnalyticsPart, AnalyticsSummary } from '@msrp/contracts';
import {
  formatAverage,
  formatAverageDifference,
  formatCountDifference,
  formatShare,
  formatShareDifference,
} from '@msrp/contracts/statistics';
import type { Locale, TFunction } from '@msrp/i18n';

/** What the page and the downloaded report have in common. No React here. */
export const METRICS = [
  'submitted',
  'resolved',
  'rejected',
  'average',
  'onTime',
  'reopened',
] as const;
export type Metric = (typeof METRICS)[number];
/** Parts and averages that both the figures and the rows of districts and departments show. */
export const measuresOf = (figures: AnalyticsFigures) => {
  const { closed, rejected, onTime, reopened, resolutionSeconds } = figures;
  return {
    rejected: { part: rejected, whole: closed + rejected },
    average: { seconds: resolutionSeconds, count: closed },
    onTime: { part: onTime, whole: closed },
    reopened: { part: reopened, whole: closed },
  };
};

/** A metric in the chosen period and in the one before (ANL-02), in the texts of the page. */
export interface MetricRow {
  readonly id: Metric;
  readonly current: string;
  readonly previous: string;
  readonly difference: string;
}

/** The values of one period, in the order of the metrics. */
function valuesOf(figures: AnalyticsFigures, locale: Locale): Record<Metric, string> {
  const { rejected, average, onTime, reopened } = measuresOf(figures);
  return {
    submitted: String(figures.submitted),
    resolved: String(figures.closed),
    rejected: formatShare(rejected, locale),
    average: formatAverage(average, locale),
    onTime: formatShare(onTime, locale),
    reopened: formatShare(reopened, locale),
  };
}

export function rowsOf(
  current: AnalyticsFigures,
  previous: AnalyticsFigures,
  locale: Locale,
): MetricRow[] {
  const [now, before] = [measuresOf(current), measuresOf(previous)];
  const share = (id: 'rejected' | 'onTime' | 'reopened') =>
    formatShareDifference(now[id], before[id], locale);
  const differences: Record<Metric, string> = {
    submitted: formatCountDifference(current.submitted, previous.submitted),
    resolved: formatCountDifference(current.closed, previous.closed),
    ...{ rejected: share('rejected'), onTime: share('onTime'), reopened: share('reopened') },
    average: formatAverageDifference(now.average, before.average, locale),
  };
  const [values, valuesBefore] = [valuesOf(current, locale), valuesOf(previous, locale)];
  return METRICS.map((id) => ({
    ...{ id, current: values[id], previous: valuesBefore[id], difference: differences[id] },
  }));
}

/** The values of a district or department, in the order of the metrics and then overdue now. */
export function partValuesOf({ current, overdueNow }: AnalyticsPart, locale: Locale): string[] {
  const own = valuesOf(current, locale);
  return [
    ...METRICS.map((id) => own[id]),
    formatShare({ part: overdueNow.overdue, whole: overdueNow.active }, locale),
  ];
}

/** The two ways to divide a city (ANL-01), with their texts. */
export const DIMENSIONS = {
  districtId: {
    list: 'districts',
    one: 'statistics.district',
    all: 'statistics.allDistricts',
    table: 'statistics.byDistrict',
    unknown: 'statistics.unknownDistrict',
    inactive: 'statistics.inactiveDistrict',
  },
  departmentId: {
    list: 'departments',
    one: 'statistics.department',
    all: 'statistics.allDepartments',
    table: 'statistics.byDepartment',
    unknown: 'statistics.unknownDepartment',
    inactive: 'statistics.inactiveDepartment',
  },
} as const;
export type Dimension = keyof typeof DIMENSIONS;
export const NAMES = ['districtId', 'departmentId'] as const satisfies Dimension[];

/** What the catalog does not know cannot be asked for. */
export const canBeChosen = ({ id }: AnalyticsPart) => id !== 'unknown';

export function nameOf(
  t: TFunction,
  dimension: Dimension,
  part: AnalyticsPart,
  locale: Locale,
): string {
  const { unknown, inactive } = DIMENSIONS[dimension];
  if (part.name === null) return t(canBeChosen(part) ? 'statistics.noDepartment' : unknown);
  const name = part.name[locale];
  return part.isActive ? name : t(inactive, { name });
}

/** What may be wrong with the figures (ANL-08), as the page says it. */
export const noticesOf = ({ upToDateAt, isLate, history }: AnalyticsSummary) =>
  [
    history === 'PREPARING' && ('statistics.preparing' as const),
    upToDateAt === null && ('statistics.unknownTime' as const),
    upToDateAt !== null && isLate && ('statistics.late' as const),
    history === 'INCOMPLETE' && ('statistics.incomplete' as const),
  ].filter((key) => key !== false);
