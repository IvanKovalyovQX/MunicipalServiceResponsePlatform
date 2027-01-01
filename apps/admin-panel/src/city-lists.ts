import type { AdminCity } from '@msrp/contracts';
import { toLoadable } from '@msrp/ui/app';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ADMIN, api } from './session.ts';

/** Every city, for admins only. */
export const ALL_CITIES = [ADMIN, 'cities'];
/** Those that residents see. */
export const PUBLIC_CITIES = ['cities'];

/** Residents do not see it, and its pages work: everything is set up before it is opened. */
export const isPrepared = ({
  awaitsOpening,
  hasMap,
}: Pick<AdminCity, 'awaitsOpening' | 'hasMap'>) => awaitsOpening === true && hasMap === true;

/** What the pages of a city need to know about it. */
export interface PanelCity extends Pick<
  AdminCity,
  'id' | 'name' | 'enabled' | 'awaitsOpening' | 'hasMap'
> {
  /** Residents see it. A city that has just been enabled, or has no map yet, is not there. */
  readonly isPublic: boolean;
}

/** D-10: every city, and whether its pages can be opened. */
export function useCities() {
  const all = useQuery({
    queryKey: ALL_CITIES,
    queryFn: ({ signal }) => api.listAdminCities(signal),
  });
  const open = useQuery({
    queryKey: PUBLIC_CITIES,
    queryFn: ({ signal }) => api.listCities(signal),
  });
  const cities =
    open.data &&
    all.data?.map(({ id, name, enabled, awaitsOpening, hasMap }): PanelCity => {
      const isPublic = open.data.some((city) => city.id === id);
      return { id, name, enabled, awaitsOpening, hasMap, isPublic };
    });
  return toLoadable({
    ...{ data: cities, error: all.error ?? open.error },
    refetch: () => Promise.all([all.refetch(), open.refetch()]),
  });
}

/** Reads both lists of cities again, or everything that the open page of a city shows. */
export function useReadAgain(): (what: 'lists' | 'page') => Promise<unknown> {
  const client = useQueryClient();
  return (what) =>
    Promise.all(
      [what === 'lists' ? ALL_CITIES : [ADMIN], PUBLIC_CITIES].map((queryKey) =>
        client.invalidateQueries({ queryKey }),
      ),
    );
}
