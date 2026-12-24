import { toLoadable } from '@msrp/ui/app';
import { useQueries, useQuery } from '@tanstack/react-query';
import type { UnitsByCity } from './assignment-fields.tsx';
import { api } from './session.ts';

export const useCities = () =>
  useQuery({ queryKey: ['cities'], queryFn: ({ signal }) => api.listCities(signal) });

/** Units of every city that is chosen somewhere on the page. */
export function useUnits(cityIds: readonly string[]): UnitsByCity {
  const ids = [...new Set(cityIds)].filter((id) => id !== '');
  const results = useQueries({
    queries: ids.map((cityId) => ({
      queryKey: ['units', cityId],
      queryFn: ({ signal }: { signal: AbortSignal }) => api.listUnits(cityId, signal),
    })),
  });
  return new Map(
    results.flatMap((result, index) => {
      const id = ids[index];
      return id === undefined ? [] : [[id, toLoadable(result)] as const];
    }),
  );
}
