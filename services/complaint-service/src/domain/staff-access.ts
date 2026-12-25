import type { Complaint, StaffActor } from './complaint.ts';

/** A staff member with the present access. */
export interface StaffMember extends StaffActor {
  readonly cityId: string | null;
  readonly unitIds: readonly string[];
}
export type StaffAction = 'take' | 'release' | 'transfer' | 'reject' | 'close';

type Place = Pick<Complaint, 'cityId' | 'unitId'>;

/** Role table: own units, own city, all cities. What is outside looks unknown. */
export function canSee({ role, cityId, unitIds }: StaffMember, complaint: Place): boolean {
  if (role === 'PLATFORM_ADMIN') return true;
  if (cityId === null || cityId !== complaint.cityId) return false;
  if (role !== 'EXECUTOR') return true;
  return complaint.unitId !== null && unitIds.includes(complaint.unitId);
}

/** What a role may ever do, whatever the complaint. */
export const ROLE_ACTIONS: Readonly<Record<StaffActor['role'], readonly StaffAction[]>> = {
  EXECUTOR: ['take', 'release', 'transfer', 'reject', 'close'],
  CONTROLLER: [],
  PORTAL_ADMIN: ['release', 'transfer', 'reject'],
  PLATFORM_ADMIN: [],
};

/** What this person may do with this complaint now. The transitions decide again when it is done. */
export function allowedActions(staff: StaffMember, complaint: Complaint): StaffAction[] {
  if (!canSee(staff, complaint)) return [];
  const { status, assigneeId } = complaint;
  if (status !== 'OPEN' && status !== 'IN_PROGRESS') return [];
  const isMine = assigneeId === staff.id;
  return ROLE_ACTIONS[staff.role].filter((action) => {
    if (status === 'OPEN') return action !== 'release' && action !== 'close';
    return action !== 'take' && (isMine || staff.role === 'PORTAL_ADMIN');
  });
}

/** D-06: only a portal admin decides what the public sees, and never of a rejected complaint. */
export const canModerate = (staff: StaffMember, complaint: Complaint): boolean =>
  staff.role === 'PORTAL_ADMIN' && canSee(staff, complaint) && complaint.status !== 'REJECTED';

/** The access of a person as an event of identity-service tells it. */
export interface StaffAccess {
  readonly staffId: string;
  readonly revision: number;
  readonly active: boolean;
  readonly role: StaffActor['role'];
  readonly cityId: string | null;
  readonly unitIds: readonly string[];
}

/** STF-06: whether the person can go on working on a complaint that they have taken. */
export const coversWork = (access: StaffAccess, complaint: Place): boolean =>
  access.active &&
  access.role === 'EXECUTOR' &&
  access.cityId === complaint.cityId &&
  complaint.unitId !== null &&
  access.unitIds.includes(complaint.unitId);
