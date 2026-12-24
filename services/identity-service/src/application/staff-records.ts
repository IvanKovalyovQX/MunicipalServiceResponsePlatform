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

/** Reads staff with their roles in two queries, whatever their number. Keeps the given order. */
export async function loadStaffList(
  conn: Connection,
  ids: readonly string[],
  lock = false,
): Promise<StaffRecord[]> {
  if (ids.length === 0) return [];
  const query = conn
    .select()
    .from(staff)
    .where(inArray(staff.id, [...ids]));
  const people = await (lock ? query.for('update') : query);
  const roles = await conn
    .select()
    .from(staffRole)
    .where(inArray(staffRole.staffId, [...ids]));
  return ids.flatMap((id) => {
    const person = people.find((row) => row.id === id);
    const own = roles.filter(({ staffId }) => staffId === id);
    const [first] = own;
    if (!person || !first) return [];
    const unitIds = own.flatMap(({ unitId }) => (unitId ? [unitId] : []));
    return [{ ...person, role: first.role, cityId: first.cityId, unitIds }];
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
