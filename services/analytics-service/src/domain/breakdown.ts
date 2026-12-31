import type {
  AnalyticsBreakdown,
  AnalyticsFigures,
  AnalyticsOverdue,
  AnalyticsPart,
} from '@msrp/contracts';
import type { CityStructure } from '@msrp/contracts/internal';
import { unitsAbove } from './alerts.ts';

export type Counts = Omit<AnalyticsFigures, 'resolutionSeconds'> & {
  readonly resolutionMs: number;
};
/**
 * What counts for one district and one unit, each metric by its own columns (spec 4.2). A pair
 * exists exactly when something of any time counts for it.
 */
export interface Pair extends AnalyticsOverdue {
  readonly districtId: string | null;
  /** Null without a department. */
  readonly unitId: string | null;
  readonly current: Counts;
  readonly previous: Counts;
}

/** Complaints that no department has. Can be chosen. */
export const NONE = 'none';
/** What the catalog does not know. Never the same as `none`. */
const UNKNOWN = 'unknown';

export interface Choice {
  readonly districtId?: string | undefined;
  /** An ID or `none`. */
  readonly departmentId?: string | undefined;
}
export const isFiltered = ({ districtId, departmentId }: Choice) =>
  districtId !== undefined || departmentId !== undefined;

/** The chosen parts that the city does not have. */
export function strangersIn(choice: Choice, structure: CityStructure): (keyof Choice)[] {
  const has = (parts: readonly { readonly id: string }[], id: string | undefined) =>
    id === undefined || parts.some((part) => part.id === id);
  const { districtId, departmentId } = choice;
  return [
    ...(has(structure.districts, districtId) ? [] : (['districtId'] as const)),
    ...(departmentId === NONE || has(structure.departments, departmentId)
      ? []
      : (['departmentId'] as const)),
  ];
}

interface Placed {
  readonly district: string;
  readonly department: string;
  readonly pair: Pair;
}

function add(counts: readonly Counts[]): AnalyticsFigures {
  const sum = (name: keyof Counts) => counts.reduce((total, one) => total + one[name], 0);
  return {
    ...{ submitted: sum('submitted'), closed: sum('closed'), rejected: sum('rejected') },
    ...{ onTime: sum('onTime'), reopened: sum('reopened') },
    // Rounded once, after adding.
    resolutionSeconds: Math.round(sum('resolutionMs') / 1_000),
  };
}
const addOverdue = (pairs: readonly Pair[]): AnalyticsOverdue => ({
  active: pairs.reduce((total, { active }) => total + active, 0),
  overdue: pairs.reduce((total, { overdue }) => total + overdue, 0),
});

export interface CityParts {
  readonly current: AnalyticsFigures;
  readonly previous: AnalyticsFigures;
  readonly overdueNow: AnalyticsOverdue;
  readonly breakdown: AnalyticsBreakdown | null;
  /** Something counts for a unit or a district that the structure does not have. */
  readonly hasUnknown: boolean;
}

/** Figures of the whole city, for which no structure is needed. */
export function wholeCity(pairs: readonly Pair[]): CityParts {
  return {
    current: add(pairs.map(({ current }) => current)),
    previous: add(pairs.map(({ previous }) => previous)),
    ...{ overdueNow: addOverdue(pairs), breakdown: null, hasUnknown: false },
  };
}

/** Figures of the chosen part, and each district and department under the other choice (D-01). */
export function partsOf(
  pairs: readonly Pair[],
  structure: CityStructure,
  { districtId, departmentId }: Choice,
): CityParts {
  const districts = new Set(structure.districts.map(({ id }) => id));
  const departmentOf = new Map(structure.units.map((unit) => [unit.id, unit.departmentId]));
  const placed = pairs.map((pair): Placed => {
    const { districtId: district, unitId } = pair;
    return {
      district: district !== null && districts.has(district) ? district : UNKNOWN,
      department: unitId === null ? NONE : (departmentOf.get(unitId) ?? UNKNOWN),
      pair,
    };
  });
  // Of the whole city, whatever is chosen. The ID of a unit is not part of the answer.
  const alerts = unitsAbove(pairs, structure).map(
    ({ districtId: district, departmentId: department, active, overdue, thresholdPercent }) => ({
      ...{ districtId: district, departmentId: department },
      ...{ active, overdue, thresholdPercent },
    }),
  );
  const alerted = new Set(alerts.flatMap((it) => [it.districtId, it.departmentId]));
  const inDistrict = placed.filter((it) => districtId === undefined || it.district === districtId);
  const ofDepartment = placed.filter(
    (it) => departmentId === undefined || it.department === departmentId,
  );

  const list = (
    dimension: 'district' | 'department',
    known: CityStructure['districts'],
    chosen: string | undefined,
    counted: readonly Placed[],
  ): AnalyticsPart[] => {
    const everCounted = new Set(placed.map((it) => it[dimension]));
    const row = (id: string, name: AnalyticsPart['name'], isActive: boolean | null) => {
      const own = counted.filter((it) => it[dimension] === id).map(({ pair }) => pair);
      const current = add(own.map((pair) => pair.current));
      return { id, name, isActive, current, overdueNow: addOverdue(own) };
    };
    return [
      ...known
        .filter(
          ({ id, active }) => active || everCounted.has(id) || alerted.has(id) || id === chosen,
        )
        .map(({ id, name, active }) => row(id, name, active)),
      ...(everCounted.has(UNKNOWN) ? [row(UNKNOWN, null, null)] : []),
      ...(dimension === 'department' ? [row(NONE, null, null)] : []),
    ];
  };

  return {
    ...wholeCity(inDistrict.filter((it) => ofDepartment.includes(it)).map(({ pair }) => pair)),
    breakdown: {
      districts: list('district', structure.districts, districtId, ofDepartment),
      departments: list('department', structure.departments, departmentId, inDistrict),
      alerts,
    },
    hasUnknown: placed.some((it) => it.district === UNKNOWN || it.department === UNKNOWN),
  };
}
