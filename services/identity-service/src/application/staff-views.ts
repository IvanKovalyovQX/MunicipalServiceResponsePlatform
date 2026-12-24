import type { CityRef, StaffAccount, StaffMe, Unit } from '@msrp/contracts';
import type { CityUnits } from '../infrastructure/geo-directory.ts';
import { staffSessionLeft } from '../domain/session-policy.ts';
import type { Context } from './context.ts';
import type { StaffRecord } from './staff-records.ts';

interface Scope {
  readonly cityId: string | null;
  readonly unitIds: readonly string[];
}

/** Shown while geo-service cannot be asked. The ID stays, so nobody looks as if without a city. */
const UNKNOWN_NAME = { uk: '—', en: '—' };

/**
 * Adds city and unit names. Each city is looked up once, whatever the number of rows. A failed
 * lookup never fails the request: the change that is being shown may already be committed. Units
 * are then left out, because their districts are known only to geo-service.
 */
export async function describeScopes<T extends Scope>(
  { geo }: Context,
  rows: readonly T[],
): Promise<{ row: T; city: CityRef | null; units: Unit[] }[]> {
  const cityIds = [...new Set(rows.flatMap(({ cityId }) => (cityId ? [cityId] : [])))];
  const lookUp = async (id: string): Promise<readonly [string, CityUnits | null]> => {
    const withoutNames = { city: { id, name: UNKNOWN_NAME }, units: [] };
    return [id, await geo.cityUnitsForDisplay(id).catch(() => withoutNames)];
  };
  const cities = new Map(await Promise.all(cityIds.map(lookUp)));
  return rows.map((row) => {
    const known = row.cityId ? cities.get(row.cityId) : null;
    return {
      row,
      city: known?.city ?? null,
      units: known?.units.filter(({ id }) => row.unitIds.includes(id)) ?? [],
    };
  });
}

export async function toStaffMe(
  context: Context,
  person: StaffRecord,
  sessionStartedAt: Date,
): Promise<StaffMe> {
  const [described] = await describeScopes(context, [person]);
  const { id, name, email, role, locale } = person;
  const { city = null, units = [] } = described ?? {};
  const session = {
    ...staffSessionLeft(sessionStartedAt, context.clock.now()),
    warningSeconds: context.sessionWarningSeconds,
  };
  return { id, name, email, role, city, units, locale, session };
}

export async function toStaffAccounts(
  context: Context,
  people: readonly StaffRecord[],
): Promise<StaffAccount[]> {
  return (await describeScopes(context, people)).map(({ row, city, units }) => ({
    id: row.id,
    name: row.name,
    email: row.email,
    status: row.status,
    role: row.role,
    city,
    units,
    twoFactorEnabled: row.totpEnrolledAt !== null,
    createdAt: row.createdAt.toISOString(),
  }));
}
