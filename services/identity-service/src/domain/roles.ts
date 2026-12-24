import type { StaffRole } from '@msrp/contracts';

export const STAFF_ROLES: readonly StaffRole[] = [
  'EXECUTOR',
  'CONTROLLER',
  'PORTAL_ADMIN',
  'PLATFORM_ADMIN',
];

export interface Approver {
  readonly id: string;
  readonly role: StaffRole;
  readonly cityId: string | null;
}
export interface RoleInCity {
  readonly role: StaffRole;
  readonly cityId: string | null;
}

export const isApprover = (role: StaffRole) => role === 'PORTAL_ADMIN' || role === 'PLATFORM_ADMIN';

/** The roles a portal admin may grant and manage, in their own city only (DF-15). */
export const PORTAL_ADMIN_MANAGES: readonly StaffRole[] = ['EXECUTOR', 'CONTROLLER'];

/** STF-03, D-04: the same rule covers granting a role and managing its holder. */
export function canManage(approver: Approver, target: RoleInCity): boolean {
  if (approver.role === 'PLATFORM_ADMIN') return true;
  return (
    approver.role === 'PORTAL_ADMIN' &&
    approver.cityId !== null &&
    approver.cityId === target.cityId &&
    PORTAL_ADMIN_MANAGES.includes(target.role)
  );
}

export interface Assignment extends RoleInCity {
  readonly unitIds: readonly string[];
}

export type AssignmentProblem = 'CITY_REQUIRED' | 'UNIT_REQUIRED' | 'UNIT_NOT_IN_CITY';

/** Units the person may keep although they are inactive: same role and same city only (DF-12). */
export const heldUnits = (current: Assignment, cityId: string | null): readonly string[] =>
  current.role === 'EXECUTOR' && current.cityId === cityId ? current.unitIds : [];

/**
 * Checks a role with its scope (ROLE-03, DF-15, DF-16) and returns what to store.
 * `activeUnitIds` are the active units of `cityId`, `heldUnitIds` those the person keeps (D-02).
 */
export function assign(
  { role, cityId, unitIds }: Assignment,
  activeUnitIds: readonly string[],
  heldUnitIds: readonly string[] = [],
): Assignment | AssignmentProblem {
  if (role === 'PLATFORM_ADMIN') return { role, cityId: null, unitIds: [] };
  if (cityId === null) return 'CITY_REQUIRED';
  if (role !== 'EXECUTOR') return { role, cityId, unitIds: [] };
  const unique = [...new Set(unitIds)];
  if (unique.length === 0) return 'UNIT_REQUIRED';
  const allowed = [...activeUnitIds, ...heldUnitIds];
  if (!unique.every((id) => allowed.includes(id))) return 'UNIT_NOT_IN_CITY';
  return { role, cityId, unitIds: unique };
}
