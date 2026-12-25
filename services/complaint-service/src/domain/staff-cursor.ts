import { createHash } from 'node:crypto';
import type { StaffMember } from './staff-access.ts';

/** The filters of a staff list as they were asked for. Absent ones are not set. */
export interface StaffFilters {
  readonly status: 'active' | 'OPEN' | 'IN_PROGRESS' | 'CLOSED' | 'REJECTED';
  readonly categoryId?: string;
  readonly districtId?: string;
  readonly unitId?: string;
  readonly cityId?: string;
  /** Days of the city, `YYYY-MM-DD`. */
  readonly from?: string;
  readonly to?: string;
  readonly priority?: boolean;
  readonly mine?: boolean;
  readonly unrouted?: boolean;
}

const scopeOf = (list: string, parts: readonly unknown[]) =>
  `${list} ${createHash('sha256').update(JSON.stringify(parts)).digest('base64url')}`;

/** Names a list for its cursor: another person, another access or another filter is another list. */
export function staffListScope(staff: StaffMember, filters: StaffFilters): string {
  const { id, role, cityId, unitIds } = staff;
  const chosen = Object.entries(filters)
    .filter(([, value]) => value !== undefined)
    .sort(([one], [other]) => (one < other ? -1 : 1));
  return scopeOf('staff', [id, role, cityId, [...unitIds].sort(), chosen]);
}

/** The complaints that wait for a decision. */
export const moderationScope = ({ id, cityId }: StaffMember): string =>
  scopeOf('moderation', [id, cityId]);
