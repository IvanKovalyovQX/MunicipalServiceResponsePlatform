import type { CityRef, StaffAccount, StaffMe, StaffUnit } from '@msrp/contracts';
import { staffSessionLeft } from '../domain/session-policy.ts';
import { describeUnits, type KnownUnits } from '../domain/staff-units.ts';
import type { Context } from './context.ts';
import type { StaffRecord } from './staff-records.ts';
import type { CityUnits } from './staff-scope.ts';

interface Scope {
  readonly cityId: string | null;
  readonly unitIds: readonly string[];
}

/** Shown while geo-service cannot be asked. The ID stays, so nobody looks as if without a city. */
const UNKNOWN_NAME = { uk: '—', en: '—' };
const NOTHING_KNOWN: KnownUnits = { units: [], isCurrent: false };

/** `read`, or a refusal when the whole request has to stop reading. */
const within = <T>(read: Promise<T>, until: AbortSignal | undefined): Promise<T> => {
  if (!until) return read;
  const stop = new Promise<never>((_resolve, reject) => {
    const refuse = () => reject(new Error('Too late'));
    if (until.aborted) refuse();
    else until.addEventListener('abort', refuse, { once: true });
  });
  return Promise.race([read, stop]);
};

/** The answers for each of `ids`, asked in parallel and once for each. */
async function lookUpAll<T>(ids: readonly (string | null)[], read: (id: string) => Promise<T>) {
  const distinct = [...new Set(ids)].filter((id) => id !== null);
  return new Map(await Promise.all(distinct.map(async (id) => [id, await read(id)] as const)));
}

/**
 * Adds city and unit names. A failed lookup never fails the request: the change that is being
 * shown may already be committed. Cities and units fail separately (DF-09), and the catalog is
 * asked only for cities where someone has units. `read` holds units that this request has read
 * already: waiting for a slow catalog twice would take longer than the gateway waits. For the same
 * reason the names are given up when its limit ends.
 */
export async function describeScopes<T extends Scope>(
  { geo, catalog }: Pick<Context, 'geo' | 'catalog'>,
  rows: readonly T[],
  read?: CityUnits,
): Promise<{ row: T; city: CityRef | null; units: StaffUnit[] }[]> {
  const withUnits = rows.filter(({ unitIds }) => unitIds.length > 0);
  const [cities, units] = await Promise.all([
    lookUpAll(
      rows.map(({ cityId }) => cityId),
      (id) => within(geo.cityForDisplay(id), read?.until).catch(() => ({ id, name: UNKNOWN_NAME })),
    ),
    lookUpAll(
      withUnits.map(({ cityId }) => cityId),
      (id) =>
        read?.cityId === id
          ? Promise.resolve({ units: read.units, isCurrent: true })
          : catalog.unitsForDisplay(id),
    ),
  ]);
  return rows.map((row) => {
    const known = units.get(row.cityId ?? '') ?? NOTHING_KNOWN;
    const city = cities.get(row.cityId ?? '') ?? null;
    return { row, city, units: describeUnits(row.unitIds, known) };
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
  read?: CityUnits,
): Promise<StaffAccount[]> {
  return (await describeScopes(context, people, read)).map(({ row, city, units }) => ({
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
