import { useTranslation } from '@msrp/i18n';
import { StateMessage } from '@msrp/ui';
import { toLoadable, type Loadable } from '@msrp/ui/app';
import { useQuery } from '@tanstack/react-query';
import type { City } from '@msrp/contracts';
import type { ReactNode } from 'react';
import { ApiError } from './api.ts';
import { isObjectId } from './map-location.ts';
import { api } from './session.tsx';

export function useCities() {
  const query = useQuery({ queryKey: ['cities'], queryFn: ({ signal }) => api.listCities(signal) });
  return toLoadable(query);
}

export function useDistricts(cityId: string) {
  const query = useQuery({
    queryKey: ['districts', cityId],
    queryFn: ({ signal }) => api.listDistricts(cityId, signal),
  });
  return toLoadable(query);
}

/** `value` comes from the address, so it can be anything. Null asks for nothing. */
export function useObject(value: string | null) {
  const query = useQuery({
    queryKey: ['object', value],
    enabled: value !== null,
    queryFn: ({ signal }) =>
      isObjectId(value)
        ? api.getObject(value, signal)
        : Promise.reject(new ApiError(404, 'NOT_FOUND')),
  });
  return toLoadable(query);
}

export function useNearby(id: string | null) {
  const query = useQuery({
    queryKey: ['nearby', id],
    enabled: id !== null,
    queryFn: ({ signal }) => api.listNearby(id ?? '', signal),
  });
  return toLoadable(query);
}

export function useSections(value: string | null) {
  const query = useQuery({
    queryKey: ['sections', value],
    enabled: value !== null,
    queryFn: ({ signal }) =>
      isObjectId(value) ? api.listStreetSegments(value, signal) : Promise.resolve([]),
  });
  return toLoadable(query);
}

/** Instead of the map: why the data is not here yet. */
export function DataState({ value }: { value: Loadable<unknown> }): ReactNode {
  const { t } = useTranslation();
  if (value.status === 'loading') return <StateMessage kind="loading" text={t('state.loading')} />;
  if (value.status === 'ready') return <NotFound />;
  const { error, retry } = value;
  if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
    return <NotFound />;
  }
  return <Failed retry={retry} />;
}

function Failed({ retry }: { retry: () => void }) {
  const { t } = useTranslation();
  const action = { label: t('state.retry'), onClick: retry };
  return <StateMessage kind="error" text={t('state.error')} action={action} />;
}

/** Instead of the map of a city that is not in the list, or not yet. */
export function NoCityState({ cities }: { cities: Loadable<readonly City[]> }): ReactNode {
  const { t } = useTranslation();
  if (cities.status === 'loading') return <StateMessage kind="loading" text={t('state.loading')} />;
  // Whatever the reason: it does not say that there is no city, and no such page.
  if (cities.status === 'error') return <Failed retry={cities.retry} />;
  if (cities.data.length > 0) return <NotFound />;
  return <StateMessage heading kind="empty" text={t('state.empty')} />;
}

export function NotFound() {
  const { t } = useTranslation();
  return <StateMessage heading kind="error" text={t('state.notFound')} />;
}
