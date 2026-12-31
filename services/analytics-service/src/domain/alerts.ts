import type { AnalyticsAlert, AnalyticsOverdue } from '@msrp/contracts';
import type { CityStructure } from '@msrp/contracts/internal';

/** What is open or in progress now, and how much of it is overdue. */
export interface UnitCounts extends AnalyticsOverdue {
  /** Null without a department. */
  readonly unitId: string | null;
}
export interface UnitAlert extends AnalyticsAlert {
  readonly unitId: string;
}

/** ANL-05. Whole counts, so that no rounding decides. A share equal to the threshold is not above. */
export const isAbove = ({ active, overdue }: AnalyticsOverdue, thresholdPercent: number): boolean =>
  overdue * 100 > thresholdPercent * active;

/**
 * The units above their threshold now, of the whole city. A unit can have several counts, because
 * a complaint also names a district of its own. One that the structure does not have, or whose
 * district or department it does not have, is not judged.
 */
export function unitsAbove(
  counts: readonly UnitCounts[],
  { units, districts, departments }: CityStructure,
): UnitAlert[] {
  const totals = new Map<string, AnalyticsOverdue>();
  for (const { unitId, active, overdue } of counts) {
    if (unitId === null) continue;
    const total = totals.get(unitId) ?? { active: 0, overdue: 0 };
    totals.set(unitId, { active: total.active + active, overdue: total.overdue + overdue });
  }
  const known = new Set([...districts, ...departments].map(({ id }) => id));
  return units.flatMap(({ id, districtId, departmentId, overdueThresholdPercent }) => {
    const total = totals.get(id);
    if (!total || !isAbove(total, overdueThresholdPercent)) return [];
    if (!known.has(districtId) || !known.has(departmentId)) return [];
    const thresholdPercent = overdueThresholdPercent;
    return [{ unitId: id, districtId, departmentId, ...total, thresholdPercent }];
  });
}
