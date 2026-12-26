export interface Route {
  readonly districtId: string;
  readonly unitId: string;
}
export interface Unit {
  readonly id: string;
  readonly departmentId: string;
  readonly districtId: string;
}

/** A new category goes to every unit of its main department, active or not (D-14). */
export const initialRoutes = (units: readonly Unit[], departmentId: string): Route[] =>
  units
    .filter((unit) => unit.departmentId === departmentId)
    .map(({ id, districtId }) => ({ districtId, unitId: id }));

/**
 * After a change of the main department (D-03). A route to a unit of the old one goes to the unit
 * of the new one in the district of that unit. Every other route stays, and none appears or goes.
 */
export function moveRoutes(
  routes: readonly Route[],
  units: readonly Unit[],
  departments: { readonly from: string; readonly to: string },
): Route[] {
  const byId = new Map(units.map((unit) => [unit.id, unit]));
  return routes.map((route) => {
    const old = byId.get(route.unitId);
    if (old?.departmentId !== departments.from) return route;
    const next = units.find(
      (unit) => unit.departmentId === departments.to && unit.districtId === old.districtId,
    );
    return next ? { ...route, unitId: next.id } : route;
  });
}

/** Where a route may lead (ADM-06), also in a hidden district: it works when that returns. */
export const canLeadTo = (
  unit: { readonly districtId: string; readonly isClosed: boolean } | null,
  districtId: string,
): boolean => unit !== null && !unit.isClosed && unit.districtId === districtId;

/**
 * What a change does. A route has no version: the admin names the unit that they saw, or none.
 * Stale comes first, also when the wanted unit is the present one.
 */
export function routeChange(
  current: string | null,
  { seenUnitId, unitId }: { readonly seenUnitId: string | null; readonly unitId: string | null },
): 'STALE' | 'SAME' | 'SET' | 'REMOVE' {
  if (current !== seenUnitId) return 'STALE';
  if (current === unitId) return 'SAME';
  return unitId === null ? 'REMOVE' : 'SET';
}
