import type { AnalyticsFigures, AnalyticsPart, AnalyticsSummary } from '@msrp/contracts';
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
