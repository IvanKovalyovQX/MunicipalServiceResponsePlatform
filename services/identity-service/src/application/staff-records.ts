import type { StaffRole } from '@msrp/contracts';
import { eq, inArray } from 'drizzle-orm';
import type { Assignment } from '../domain/roles.ts';
import type { Connection } from '../infrastructure/database.ts';
import { staff, staffRole } from '../infrastructure/schema.ts';

export type StaffRecord = typeof staff.$inferSelect & {
  readonly role: StaffRole;
  readonly cityId: string | null;
  readonly unitIds: string[];
};

/**
 * Reads staff with their roles in the given order. One statement, so that the revision, the role
 * and the units always belong together. It runs after the lock, so it sees what the lock waited for.
 */
export async function loadStaffList(
  conn: Connection,
  ids: readonly string[],
  lock = false,
): Promise<StaffRecord[]> {
  if (ids.length === 0) return [];
  const wanted = inArray(staff.id, [...ids]);
  if (lock) await conn.select({ id: staff.id }).from(staff).where(wanted).for('update');
  const rows = await conn
    .select({ person: staff, scope: staffRole })
    .from(staff)
    .innerJoin(staffRole, eq(staffRole.staffId, staff.id))
    .where(wanted);
  return ids.flatMap((id) => {
    const own = rows.filter(({ person }) => person.id === id);
    const [first] = own;
    if (!first) return [];
    const unitIds = own.flatMap(({ scope }) => (scope.unitId ? [scope.unitId] : []));
    const { role, cityId } = first.scope;
    return [{ ...first.person, role, cityId, unitIds }];
  });
}

export async function loadStaff(conn: Connection, id: string, lock = false) {
  return (await loadStaffList(conn, [id], lock))[0];
}

export async function saveRole(
  tx: Connection,
  staffId: string,
  { role, cityId, unitIds }: Assignment,
): Promise<void> {
  await tx.delete(staffRole).where(eq(staffRole.staffId, staffId));
  const units: readonly (string | null)[] = role === 'EXECUTOR' ? unitIds : [null];
  await tx.insert(staffRole).values(units.map((unitId) => ({ staffId, role, cityId, unitId })));
}

/** Names only, also of blocked people. Unknown IDs are left out. */
export async function staffNames(conn: Connection, ids: readonly string[]) {
  return conn
    .select({ id: staff.id, name: staff.name })
    .from(staff)
    .where(inArray(staff.id, [...ids]));
}
