import type { StaffAccount } from '@msrp/contracts';
import type { AdminApi } from './api.ts';
import { countMissing } from './route-state.ts';

/** What the numbers are made from. */
export type ReadinessApi = Pick<AdminApi, 'listRouting' | 'listStaffAccounts'>;
type Routing = Awaited<ReturnType<ReadinessApi['listRouting']>>;

export interface Share {
  readonly number: number;
  readonly total: number;
}
/** Figures only: nobody's name or address leaves this file. */
export type Readiness =
  | { readonly kind: 'unknown' }
  | { readonly kind: 'noCategory' }
  | {
      readonly kind: 'numbers';
      readonly missingRoutes: number;
      /** Without an executor, of those that get complaints. Null if the staff could not be read. */
      readonly units: Share | null;
      /** Disabled, of all. */
      readonly categories: Share;
    };

/** For both readings together, with all their pages. */
export const LIMIT_MS = 10_000;

/** Units with somebody who can take complaints, also if this person has never signed in. */
const coveredBy = (accounts: readonly StaffAccount[]): ReadonlySet<string> =>
  new Set(
    accounts
      .filter(({ role, status }) => role === 'EXECUTOR' && status === 'ACTIVE')
      .flatMap(({ units }) => units.map(({ id }) => id)),
  );

/** ADM-01. `covered` is null if the staff could not be read: that is never a number. */
export function readinessOf(routing: Routing, covered: ReadonlySet<string> | null): Readiness {
  const enabled = routing.filter((category) => category.enabled);
  if (enabled.length === 0) return { kind: 'noCategory' };
  const working = new Set(
    enabled
      .flatMap(({ rules }) => rules)
      .flatMap(({ district, unit }) => (district.active && unit?.active ? [unit.id] : [])),
  );
  return {
    ...{ kind: 'numbers', missingRoutes: countMissing(routing) },
    units: covered && {
      ...{ number: [...working].filter((id) => !covered.has(id)).length, total: working.size },
    },
    categories: { number: routing.length - enabled.length, total: routing.length },
  };
}

/**
 * Reads both lists once, without repeats and without the query cache, which would keep the names
 * and addresses of the staff. Never rejects: what is not read in time is unknown.
 */
export async function readReadiness(
  api: ReadinessApi,
  cityId: string,
  closed: AbortSignal,
): Promise<Readiness> {
  const reading = new AbortController();
  const { signal } = reading;
  const stop = () => reading.abort();
  const timer = setTimeout(stop, LIMIT_MS);
  closed.addEventListener('abort', stop);
  const stopped = new Promise<null>((resolve) => {
    signal.addEventListener('abort', () => resolve(null));
  });
  const orNull = <T>(answer: Promise<T>) => Promise.race([answer.catch(() => null), stopped]);
  try {
    const staff = orNull(api.listStaffAccounts(signal).then(coveredBy));
    const routing = await orNull(api.listRouting(cityId, signal));
    if (!routing) return { kind: 'unknown' };
    // Without an enabled category the staff do not matter.
    const withoutStaff = readinessOf(routing, null);
    return withoutStaff.kind === 'noCategory' ? withoutStaff : readinessOf(routing, await staff);
  } finally {
    clearTimeout(timer);
    closed.removeEventListener('abort', stop);
    // What nobody waits for any more.
    stop();
  }
}
