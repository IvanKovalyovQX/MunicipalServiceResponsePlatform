import type { StaffRole } from '@msrp/contracts';
import { PERIOD_FORMAT } from '@msrp/contracts/statistics';
import type { Locale, TFunction } from '@msrp/i18n';

export const KINDS = ['month', 'quarter', 'year'] as const;
export type Kind = (typeof KINDS)[number];
export const toKind = (value: string): Kind => KINDS.find((kind) => kind === value) ?? 'month';

export function kindOf(period: string): Kind {
  if (period.length === 4) return 'year';
  return period.includes('Q') ? 'quarter' : 'month';
}

/** The period of this kind that a day `YYYY-MM-DD` belongs to. */
export function periodAt(kind: Kind, day: string): string {
  const year = day.slice(0, 4);
  if (kind === 'year') return year;
  return kind === 'month' ? day.slice(0, 7) : `${year}-Q${Math.ceil(Number(day.slice(5, 7)) / 3)}`;
}

function before(period: string): string {
  const year = Number(period.slice(0, 4));
  const kind = kindOf(period);
  if (kind === 'year') return String(year - 1);
  const part = Number(period.slice(kind === 'quarter' ? 6 : 5));
  if (kind === 'quarter') return part === 1 ? `${year - 1}-Q4` : `${year}-Q${part - 1}`;
  return part === 1 ? `${year - 1}-12` : `${year}-${String(part - 1).padStart(2, '0')}`;
}

/**
 * Newest first, from the present one back to the one of the first complaint. `chosen` is offered
 * also when it is older. IDs of one kind are sorted like their times.
 */
export function periodsOf(
  kind: Kind,
  { today, firstDay }: { readonly today: string; readonly firstDay: string | null },
  chosen: string,
): string[] {
  const first = periodAt(kind, firstDay ?? today);
  const periods = [periodAt(kind, today)];
  for (let next = before(periods[0] ?? ''); next >= first; next = before(next)) periods.push(next);
  if (kindOf(chosen) === kind && !periods.includes(chosen)) periods.push(chosen);
  return periods;
}

const REGION = { uk: 'uk-UA', en: 'en-GB' } as const;

export function periodName(t: TFunction, period: string, locale: Locale): string {
  const kind = kindOf(period);
  if (kind === 'year') return period;
  const year = period.slice(0, 4);
  if (kind === 'quarter') return t('statistics.quarter', { quarter: period.slice(6), year });
  return new Intl.DateTimeFormat(REGION[locale], {
    ...{ month: 'long', year: 'numeric', timeZone: 'UTC' },
  }).format(new Date(`${period}-01`));
}

/** What a person has chosen. It is kept in the address. */
export interface Choice {
  readonly period?: string;
  /** Only of a platform admin: the others see their own city. */
  readonly cityId?: string;
  readonly districtId?: string;
  /** An ID, or `none` for complaints without a department. */
  readonly departmentId?: string;
}
export const NO_DEPARTMENT = 'none';

const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

/** Leaves out what cannot be meant: the default is shown instead. */
export function readChoice(query: URLSearchParams, role: StaffRole): Choice {
  const period = query.get('period');
  const id = (name: 'cityId' | 'districtId' | 'departmentId') => {
    const value = query.get(name);
    return value && UUID.test(value) ? { [name]: value.toLowerCase() } : {};
  };
  return {
    ...(period && PERIOD_FORMAT.test(period) ? { period } : {}),
    ...(role === 'PLATFORM_ADMIN' ? id('cityId') : {}),
    ...id('districtId'),
    ...(query.get('departmentId') === NO_DEPARTMENT
      ? { departmentId: NO_DEPARTMENT }
      : id('departmentId')),
  };
}

/** Another city has other districts and departments, so those are not kept. */
export const inCity = ({ period }: Choice, cityId: string): Choice => ({
  ...(period ? { period } : {}),
  cityId,
});

export function toQuery({ period, cityId, districtId, departmentId }: Choice): string {
  const query = new URLSearchParams();
  if (period) query.set('period', period);
  if (cityId) query.set('cityId', cityId);
  if (districtId) query.set('districtId', districtId);
  if (departmentId) query.set('departmentId', departmentId);
  return query.toString();
}
