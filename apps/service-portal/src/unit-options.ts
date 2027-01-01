import type {
  AdminDepartment,
  AdminUnit,
  Locale,
  LocalizedText,
  StaffRole,
  StaffUnit,
  Unit,
} from '@msrp/contracts';
import type { Loadable } from '@msrp/ui/app';
import type { Assignment } from './assignment.ts';

/** A unit as it is written on a screen. */
export interface UnitLine {
  readonly id: string;
  /** Absent for a unit that the catalog does not know. */
  readonly name?: LocalizedText;
  /** Tells several unknown units of one list apart. */
  readonly number?: number;
  readonly inactive: boolean;
}

/** Numbers the units without a name, but only when there are several (DF-15). */
function numbered(lines: readonly UnitLine[]): UnitLine[] {
  const nameless = lines.filter(({ name }) => !name);
  if (nameless.length < 2) return [...lines];
  return lines.map((line) => (line.name ? line : { ...line, number: nameless.indexOf(line) + 1 }));
}

/** The units of a person or request. Null when nobody could be asked about one of them. */
export function linesOf(units: readonly StaffUnit[]): UnitLine[] | null {
  if (units.some(({ state }) => state === 'UNCHECKED')) return null;
  return numbered(
    units.map(({ id, name, state }) => ({ id, name, inactive: state === 'INACTIVE' })),
  );
}

/**
 * The checkboxes of a form (D-02): the active units of the city, and every unit that the person
 * holds or the request names. Sorted by name, and units without a name come last.
 */
export function unitOptions(
  active: readonly Unit[],
  own: readonly StaffUnit[],
  locale: Locale,
): UnitLine[] {
  const missing = own.filter(({ id }) => !active.some((unit) => unit.id === id));
  const named = [
    ...active.map(({ id, name }) => ({ id, name, inactive: false })),
    ...missing.flatMap(({ id, name }) => (name ? [{ id, name, inactive: true }] : [])),
  ];
  named.sort((a, b) => a.name[locale].localeCompare(b.name[locale], locale));
  const nameless = missing.filter(({ name }) => !name).map(({ id }) => ({ id, inactive: true }));
  return numbered([...named, ...nameless]);
}

/** The units of a city that waits to be opened, named as the public list will name them. */
export function unitsBeforeOpening(
  units: readonly AdminUnit[],
  departments: readonly AdminDepartment[],
): Unit[] {
  const nameOf = new Map(departments.map(({ id, name }) => [id, name]));
  return units.flatMap(({ id, districtId, districtName, districtActive, departmentId }) => {
    const department = nameOf.get(departmentId);
    if (!districtActive || !department) return [];
    const inLocale = (locale: Locale) => `${department[locale]}, ${districtName[locale]}`;
    return [{ id, districtId, name: { uk: inLocale('uk'), en: inLocale('en') } }];
  });
}

/** Who the form is about. */
export interface UnitHolder {
  readonly city: { readonly id: string } | null;
  readonly units: readonly StaffUnit[];
}

/** Their units matter only while their own city is chosen. */
export const ownUnits = (holder: UnitHolder | undefined, cityId: string): readonly StaffUnit[] =>
  holder?.city?.id === cityId ? holder.units : [];

type Units = Loadable<readonly Unit[]> | undefined;
export type UnitsByCity = ReadonlyMap<string, Loadable<readonly Unit[]>>;

/** Everything that is selected has a checkbox, so nothing is sent that nobody can see. */
export function onlyOffered(
  value: Assignment,
  units: Units,
  own: readonly StaffUnit[],
): Assignment {
  if (units?.status !== 'ready') return value;
  const offered = new Set([...units.data, ...own].map(({ id }) => id));
  return { ...value, unitIds: value.unitIds.filter((id) => offered.has(id)) };
}

/**
 * False while units are unknown: saving could take away some that nobody sees (DF-10). Roles
 * without units are not affected. Without a chosen city the form reports the city instead.
 */
export function canSaveUnits(role: StaffRole | '', units: Units, own: readonly StaffUnit[]) {
  if (role !== 'EXECUTOR' || !units) return true;
  return units.status === 'ready' && own.every(({ state }) => state !== 'UNCHECKED');
}

/** What a form for a role shows and may send. */
export function reviewUnits(value: Assignment, units: UnitsByCity, holder?: UnitHolder) {
  const own = ownUnits(holder, value.cityId);
  const ofCity = units.get(value.cityId);
  return {
    own,
    value: onlyOffered(value, ofCity, own),
    canSave: canSaveUnits(value.role, ofCity, own),
  };
}
