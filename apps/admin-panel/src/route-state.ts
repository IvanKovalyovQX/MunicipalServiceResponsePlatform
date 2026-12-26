import type {
  AdminCategoryRouting,
  AdminDepartment,
  AdminRoutingRule,
  AdminUnit,
  Locale,
} from '@msrp/contracts';

export type RouteMark = 'missing' | 'hidden' | 'differs';

/** New complaints from here would be unrouted. Nobody can report anything in a hidden district. */
export const isMissing = ({ district, unit }: AdminRoutingRule): boolean =>
  district.active && !unit?.active;

export function marksOf(category: AdminCategoryRouting, rule: AdminRoutingRule): RouteMark[] {
  const { district, unit } = rule;
  return [
    ...(isMissing(rule) ? (['missing'] as const) : []),
    ...(district.active ? [] : (['hidden'] as const)),
    ...(unit && unit.departmentId !== category.departmentId ? (['differs'] as const) : []),
  ];
}

/** A disabled category takes no complaints, so what it lacks is marked but not counted. */
export const countMissing = (categories: readonly AdminCategoryRouting[]): number =>
  categories.filter(({ enabled }) => enabled).flatMap(({ rules }) => rules.filter(isMissing))
    .length;

/** Only the missing routes, also of disabled categories, and only categories that have one. */
export const onlyMissing = (categories: readonly AdminCategoryRouting[]): AdminCategoryRouting[] =>
  categories
    .map((category) => ({ ...category, rules: category.rules.filter(isMissing) }))
    .filter(({ rules }) => rules.length > 0);

/** Shown districts by name, then the hidden ones. */
export const inOrder = (rules: readonly AdminRoutingRule[], locale: Locale): AdminRoutingRule[] =>
  rules.toSorted(
    ({ district: a }, { district: b }) =>
      Number(b.active) - Number(a.active) || a.name[locale].localeCompare(b.name[locale], locale),
  );

export interface UnitChoice {
  readonly unitId: string;
  readonly department: AdminDepartment;
}
/** Where a route of this district may lead, in the order of the departments. */
export const choicesIn = (
  districtId: string,
  units: readonly AdminUnit[],
  departments: readonly AdminDepartment[],
): UnitChoice[] =>
  departments.flatMap((department) =>
    units
      .filter((unit) => unit.districtId === districtId && unit.departmentId === department.id)
      .map(({ id }) => ({ unitId: id, department })),
  );
