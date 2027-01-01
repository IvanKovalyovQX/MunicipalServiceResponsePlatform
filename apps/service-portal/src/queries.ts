import type { StaffMe, Unit } from '@msrp/contracts';
import { toLoadable, type Loadable } from '@msrp/ui/app';
import { ApiError } from '@msrp/ui/http';
import { queryOptions, useQueries, useQuery } from '@tanstack/react-query';
import type { UnitSource } from './city-options.ts';
import { api, queryClient } from './session.ts';
import type { Choice } from './statistics/periods.ts';
import { unitsBeforeOpening, type UnitsByCity } from './unit-options.ts';

export const useCities = (enabled = true) =>
  useQuery({ queryKey: ['cities'], queryFn: ({ signal }) => api.listCities(signal), enabled });

/**
 * For a platform admin: every city, also closed ones. It never stands in for the public list, which
 * the access request form reads (stage3-new-city-staff G-8).
 */
export const allCitiesKey = (staffId: string) => ['staff', 'cities', staffId];
export const useAllCities = (staffId: string, enabled: boolean) =>
  useQuery({
    queryKey: allCitiesKey(staffId),
    queryFn: ({ signal }) => api.listAllCities(signal),
    enabled,
  });

/** What a form of a role needs to offer cities that wait to be opened. Nothing for other staff. */
export function useClosedCities({ id, role }: StaffMe) {
  const isNeeded = role === 'PLATFORM_ADMIN';
  const cities = useAllCities(id, isNeeded);
  return isNeeded ? toLoadable(cities) : undefined;
}

/**
 * "Try again" at the units of a form. The people and requests on the page were read during the
 * same outage, so the state of their own units is read again too.
 */
export async function readUnitsAgain(refetch: () => Promise<boolean>): Promise<void> {
  if (!(await refetch())) return;
  const lists = [
    ['staff', 'accounts'],
    ['staff', 'requests'],
  ];
  await Promise.all(lists.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
}

async function readUnitsBeforeOpening(cityId: string, signal: AbortSignal): Promise<Unit[]> {
  const [units, departments] = await Promise.all([
    api.listAdminUnits(cityId, signal),
    api.listDepartments(cityId, signal),
  ]);
  return unitsBeforeOpening(units, departments);
}

/** Units of every city that is chosen somewhere on the page. */
export function useUnits(sources: readonly UnitSource[]): UnitsByCity {
  const chosen = new Map(sources.map((source) => [source.cityId, source]));
  const ids = [...chosen.keys()].filter((id) => id !== '');
  const results = useQueries({
    queries: ids.map((cityId) => {
      const isWaiting = chosen.get(cityId)?.isWaiting === true;
      return {
        queryKey: isWaiting ? ['units', cityId, 'before-opening'] : ['units', cityId],
        queryFn: ({ signal }: { signal: AbortSignal }) =>
          isWaiting ? readUnitsBeforeOpening(cityId, signal) : api.listUnits(cityId, signal),
      };
    }),
  });
  return new Map(
    results.flatMap((result, index): (readonly [string, Loadable<readonly Unit[]>])[] => {
      const id = ids[index];
      if (id === undefined) return [];
      const units = toLoadable(result);
      if (units.status !== 'error') return [[id, units]];
      const retry = () => void readUnitsAgain(async () => (await result.refetch()).isSuccess);
      return [[id, { ...units, retry }]];
    }),
  );
}

/**
 * After a refusal of units (spec 4.6) the lists are read again before the error is shown, so the
 * form offers what is possible now. Without a new answer the old lists stay.
 */
export async function withFreshUnits<T>(action: Promise<T>, ...more: string[][]): Promise<T> {
  try {
    return await action;
  } catch (error) {
    if (error instanceof ApiError && error.errors.some(({ field }) => field === 'unitIds')) {
      const keys = [['units'], ...more];
      await Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    }
    throw error;
  }
}

/**
 * Statistics of one city, period and part, for one person. Read on opening and when the person comes back
 * to the window, never by a timer (stage2-city-statistics D-4).
 */
export const statisticsQuery = (staffId: string, choice: Choice) =>
  queryOptions({
    queryKey: ['staff', 'statistics', staffId, choice],
    queryFn: ({ signal }) => api.getStatistics(choice, signal),
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: false,
    refetchInterval: false,
    // Another choice is always read again, and does not begin with old figures.
    gcTime: 0,
  });
