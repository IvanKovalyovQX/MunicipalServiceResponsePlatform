/* The forms of the statistics read, and what each of their answers has to hold. */
import type { AnalyticsSummary } from '@msrp/contracts';
import type { Check } from './measure.ts';
import type { Facts, Variant, Who } from './reads.ts';

export const SUMMARY = '/staff/analytics/summary';
/** The time zone of Kyiv: its day decides which periods have ended. */
const ZONE = 'Europe/Kyiv';

/** The quarter and the year that ended last. The 100,000 complaints are of the last 700 days. */
export function endedPeriods(now: Date): { readonly quarter: string; readonly year: string } {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, dateStyle: 'short' }).format(now);
  const [year = 0, month = 0] = day.split('-').map(Number);
  const before = Math.ceil(month / 3) - 1;
  return {
    quarter: before === 0 ? `${year - 1}-Q4` : `${year}-Q${before}`,
    year: String(year - 1),
  };
}

/** Without a period: the month of the city's present day, which can change during the run. */
export const holds =
  (period?: string): Check =>
  (body) => {
    const answer = body as unknown as AnalyticsSummary;
    const { current, breakdown, overdueNow } = answer;
    if (answer.history !== 'COMPLETE' || !current || !breakdown || !overdueNow) return false;
    return (
      answer.period.id === (period ?? answer.today.slice(0, 7)) &&
      answer.period.isUnfinished === (period === undefined) &&
      current.submitted > 0 &&
      // The generated complaints end three days ago, so a new month can have no closing yet.
      (period === undefined || current.closed > 0) &&
      overdueNow.active > 0 &&
      breakdown.districts.length > 0 &&
      breakdown.departments.length > 0 &&
      breakdown.alerts.length > 0
    );
  };

export function forms(
  { cityId, districtId, departmentId }: Pick<Facts, 'cityId' | 'districtId' | 'departmentId'>,
  now = new Date(),
): Variant[] {
  const { quarter, year } = endedPeriods(now);
  const form = (name: string, who: Who, query: Record<string, string>): Variant => {
    const search = new URLSearchParams(query).toString();
    return {
      name,
      who,
      path: search ? `${SUMMARY}?${search}` : SUMMARY,
      check: holds(query.period),
    };
  };
  return [
    form('present month', 'portalAdmin', {}),
    form('quarter', 'controller', { period: quarter }),
    form('year', 'portalAdmin', { period: year }),
    form('year, district', 'controller', { period: year, districtId }),
    form('year, district and department', 'portalAdmin', {
      period: year,
      districtId,
      departmentId,
    }),
    form('year, platform admin', 'platformAdmin', { period: year, cityId }),
  ];
}
