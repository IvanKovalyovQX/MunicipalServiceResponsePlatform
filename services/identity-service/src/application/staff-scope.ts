import type { StaffActor } from '@msrp/service-kit';
import {
  assign,
  canManage,
  isApprover,
  type Assignment,
  type AssignmentProblem,
} from '../domain/roles.ts';
import type { Connection } from '../infrastructure/database.ts';
import type { Context } from './context.ts';
import { forbidden, invalidFields, unauthenticated } from './problems.ts';
import { loadStaff, type StaffRecord } from './staff-records.ts';

/** The caller as stored now. The assertion may be a few seconds older than a block. */
export async function requireApprover(conn: Connection, actor: StaffActor): Promise<StaffRecord> {
  const approver = await loadStaff(conn, actor.accountId);
  if (approver?.status !== 'ACTIVE') throw unauthenticated();
  if (!isApprover(approver.role)) throw forbidden();
  return approver;
}

export function requireScope(approver: StaffRecord, target: Pick<Assignment, 'role' | 'cityId'>) {
  if (!canManage(approver, target)) throw forbidden();
}

const FIELDS: Record<AssignmentProblem, string> = {
  CITY_REQUIRED: 'cityId',
  UNIT_REQUIRED: 'unitIds',
  UNIT_NOT_IN_CITY: 'unitIds',
};

/** Checks a role against the cities and units that exist now. */
export async function resolveAssignment({ geo }: Context, wanted: Assignment): Promise<Assignment> {
  const { role, cityId } = wanted;
  const found = role !== 'PLATFORM_ADMIN' && cityId ? await geo.cityUnits(cityId) : null;
  if (role !== 'PLATFORM_ADMIN' && cityId && !found) {
    throw invalidFields([{ field: 'cityId', reason: 'INVALID' }]);
  }
  const result = assign(wanted, found?.units.map(({ id }) => id) ?? []);
  if (typeof result !== 'string') return result;
  const reason = result === 'UNIT_NOT_IN_CITY' ? 'INVALID' : 'REQUIRED';
  throw invalidFields([{ field: FIELDS[result], reason }]);
}
