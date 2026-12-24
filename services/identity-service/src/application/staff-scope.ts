import type { CityUnit } from '@msrp/contracts/internal';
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

/** All units of one city, as read for a decision. */
export interface CityUnits {
  readonly cityId: string | null;
  readonly units: readonly CityUnit[];
}

/**
 * Reads what an assignment is checked against, before any transaction: the city must be published,
 * and an executor needs the active units of it. Other roles never wait for the catalog (DF-09).
 */
export async function readCityUnits(
  { geo, catalog }: Pick<Context, 'geo' | 'catalog'>,
  { role, cityId }: Pick<Assignment, 'role' | 'cityId'>,
): Promise<CityUnits> {
  if (role === 'PLATFORM_ADMIN' || !cityId) return { cityId, units: [] };
  const [city, units] = await Promise.all([
    geo.city(cityId),
    role === 'EXECUTOR' ? catalog.units(cityId) : [],
  ]);
  if (!city) throw invalidFields([{ field: 'cityId', reason: 'INVALID' }]);
  return { cityId, units };
}

/** What to store for a wanted role, or a refusal that names the field. */
export function requireAssignment(
  wanted: Assignment,
  { units }: CityUnits,
  heldUnitIds: readonly string[] = [],
): Assignment {
  const active = units.filter((unit) => unit.active).map(({ id }) => id);
  const result = assign(wanted, active, heldUnitIds);
  if (typeof result !== 'string') return result;
  const reason = result === 'UNIT_NOT_IN_CITY' ? 'INVALID' : 'REQUIRED';
  throw invalidFields([{ field: FIELDS[result], reason }]);
}
