import type { AnalyticsAlert, AnalyticsBreakdown, AnalyticsPart, Locale } from '@msrp/contracts';
import { inOrder } from '@msrp/contracts/statistics';

export interface NamedAlert extends AnalyticsAlert {
  readonly department: AnalyticsPart;
  readonly district: AnalyticsPart;
}

/** ANL-05: more overdue complaints first, then as the tables order departments and districts. */
export function alertsInOrder(
  { alerts, departments, districts }: AnalyticsBreakdown,
  locale: Locale,
): NamedAlert[] {
  const inDepartments = inOrder(departments, locale);
  const inDistricts = inOrder(districts, locale);
  return alerts
    .flatMap((alert) => {
      const department = inDepartments.find(({ id }) => id === alert.departmentId);
      const district = inDistricts.find(({ id }) => id === alert.districtId);
      // The contract gives the names of every alert.
      return department && district ? [{ ...alert, department, district }] : [];
    })
    .toSorted(
      (one, other) =>
        other.overdue - one.overdue ||
        inDepartments.indexOf(one.department) - inDepartments.indexOf(other.department) ||
        inDistricts.indexOf(one.district) - inDistricts.indexOf(other.district),
    );
}
