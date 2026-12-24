import type { StaffMe, StaffRole, StaffRoleRequest, StaffUnit } from '@msrp/contracts';
import { collect, required, type Reasons } from '@msrp/ui/app';

/** A role with its city and units while it is being edited. Empty text means not chosen yet. */
export interface Assignment {
  readonly role: StaffRole | '';
  readonly cityId: string;
  readonly unitIds: readonly string[];
}

export const ASSIGNMENT_FIELDS = ['role', 'cityId', 'unitIds'] as const;
export type AssignmentField = (typeof ASSIGNMENT_FIELDS)[number];

export const EMPTY_ASSIGNMENT: Assignment = { role: '', cityId: '', unitIds: [] };

interface Holder {
  readonly role: StaffRole;
  readonly city: StaffMe['city'];
  readonly units: readonly StaffUnit[];
}

export const assignmentOf = ({ role, city, units }: Holder): Assignment => ({
  role,
  cityId: city?.id ?? '',
  unitIds: units.map(({ id }) => id),
});

/** The access form always asks for a city; a platform admin is stored without one (DF-16). */
export const hasCity = (role: Assignment['role']) => role !== 'PLATFORM_ADMIN';

export function checkAssignment(
  { role, cityId, unitIds }: Assignment,
  cityRequired: boolean,
): Reasons<AssignmentField> {
  return collect({
    role: required(role),
    cityId: cityRequired ? required(cityId) : undefined,
    unitIds: role === 'EXECUTOR' && unitIds.length === 0 ? 'REQUIRED' : undefined,
  });
}

/** Only what the role can have. Call it after `checkAssignment`. */
export function toRoleRequest({ role, cityId, unitIds }: Assignment): StaffRoleRequest {
  if (role === '') throw new Error('The role is not chosen');
  return {
    role,
    ...(hasCity(role) ? { cityId } : {}),
    ...(role === 'EXECUTOR' ? { unitIds: [...unitIds] } : {}),
  };
}
