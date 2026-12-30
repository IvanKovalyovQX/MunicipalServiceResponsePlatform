import type { StaffRole } from '@msrp/contracts';

/** Filters of a list, as they stand in the address and in the request (PRT-01). */
export const FILTERS = [
  ...(['status', 'cityId', 'categoryId', 'districtId', 'unitId'] as const),
  ...(['from', 'to', 'priority', 'mine'] as const),
] as const;
export type FilterName = (typeof FILTERS)[number];
/** What is missing is not filtered by. */
export type Filters = Readonly<Partial<Record<FilterName, string>>>;

/** A platform admin works with every city, and these mean something in one city only (DF-05). */
const IN_CITY = ['categoryId', 'districtId', 'unitId', 'from', 'to'] as const;

const UUID = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const isId = (value: string) => UUID.test(value);
function isDay(value: string): boolean {
  if (!/^\d{4}-\d\d-\d\d$/.test(value)) return false;
  const day = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(value);
}
const isOneOf =
  (...values: string[]) =>
  (value: string) =>
    values.includes(value);
const IS_VALID: Readonly<Record<FilterName, (value: string) => boolean>> = {
  status: isOneOf('active', 'OPEN', 'IN_PROGRESS', 'CLOSED', 'REJECTED'),
  ...{ cityId: isId, categoryId: isId, districtId: isId, unitId: isId },
  ...{ from: isDay, to: isDay },
  priority: isOneOf('true', 'false'),
  mine: isOneOf('true'),
};

export function isOffered(name: FilterName, role: StaffRole, isUnrouted: boolean): boolean {
  if (name === 'unitId') return !isUnrouted;
  if (name === 'mine') return role === 'EXECUTOR' && !isUnrouted;
  return name !== 'cityId' || role === 'PLATFORM_ADMIN';
}

/** Null when the address has a filter that does not exist, or not for this person. */
export function readFilters(
  query: URLSearchParams,
  role: StaffRole,
  isUnrouted: boolean,
): Filters | null {
  const filters: Partial<Record<FilterName, string>> = {};
  for (const name of FILTERS) {
    const [value, ...more] = query.getAll(name);
    if (value === undefined) continue;
    if (more.length > 0 || !IS_VALID[name](value) || !isOffered(name, role, isUnrouted))
      return null;
    // The one that applies anyway.
    if (value !== 'active') filters[name] = value;
  }
  return needsCity(filters, role) && IN_CITY.some((name) => filters[name]) ? null : filters;
}

/** Whether some filters have to wait until a city is chosen. */
export const needsCity = (filters: Filters, role: StaffRole): boolean =>
  role === 'PLATFORM_ADMIN' && filters.cityId === undefined;

export const areDaysWrong = ({ from, to }: Filters): boolean =>
  from !== undefined && to !== undefined && from > to;

export const isDefault = (filters: Filters): boolean => Object.keys(filters).length === 0;

/** A wide window keeps only these behind the button "Filters", a narrow one keeps all. */
export const isBehind = (name: FilterName): boolean =>
  ['districtId', 'unitId', 'from', 'to'].includes(name);

/** How many of the filters that are set cannot be seen while the panel is closed. */
export const countBehind = (filters: Filters, isWide: boolean): number =>
  FILTERS.filter((name) => filters[name] && (!isWide || isBehind(name))).length;

/** The same filters always give the same text. */
export function toQuery(filters: Filters): string {
  const query = new URLSearchParams();
  for (const name of FILTERS) if (filters[name]) query.set(name, filters[name]);
  return query.toString();
}

/** An empty value removes the filter. Categories, districts and units belong to one city. */
export function withFilter(filters: Filters, name: FilterName, value: string): Filters {
  const changed = { ...filters, [name]: value === 'active' ? '' : value };
  if (name === 'cityId') for (const it of IN_CITY) changed[it] = '';
  return Object.fromEntries(Object.entries(changed).filter(([, it]) => it));
}
