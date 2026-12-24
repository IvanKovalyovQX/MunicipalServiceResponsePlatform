import type { City, District } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { CityMap, DistrictMap } from '@msrp/map';
import { StateMessage } from '@msrp/ui';
import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { ApiClient, ApiError } from './api.ts';
import { MapScreen } from './map-screen.tsx';
import { CityPanel, DistrictPanel } from './panels.tsx';

const api = new ApiClient();

const useCities = () =>
  useQuery({ queryKey: ['cities'], queryFn: ({ signal }) => api.listCities(signal) });
const useDistricts = (cityId: string) =>
  useQuery({
    queryKey: ['districts', cityId],
    queryFn: ({ signal }) => api.listDistricts(cityId, signal),
  });

type Query = Pick<ReturnType<typeof useCities>, 'isPending' | 'isError' | 'error'> & {
  refetch: () => unknown;
};

/** The first unfinished or failed query as a message, or null when all data is ready. */
function useQueryState(queries: readonly Query[]): ReactNode {
  const { t } = useTranslation();
  const failed = queries.find((query) => query.isError);
  if (failed) {
    const { error } = failed;
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
      return <StateMessage kind="error" text={t('state.notFound')} />;
    }
    const action = { label: t('state.retry'), onClick: () => void failed.refetch() };
    return <StateMessage kind="error" text={t('state.error')} action={action} />;
  }
  if (queries.some((query) => query.isPending)) {
    return <StateMessage kind="loading" text={t('state.loading')} />;
  }
  return null;
}

/** Replaces the map with a message if its tiles cannot be loaded. The panel keeps working. */
function MapOrError({ children }: { children: (onError: () => void) => ReactNode }) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  if (failed) return <StateMessage kind="error" text={t('state.mapError')} />;
  return children(() => setFailed(true));
}

export function HomePage() {
  const { t } = useTranslation();
  const cities = useCities();
  const state = useQueryState([cities]);
  if (state) return <MapScreen map={state} />;
  const defaultId: unknown = import.meta.env.VITE_DEFAULT_CITY_ID;
  const city = cities.data?.find(({ id }) => id === defaultId) ?? cities.data?.[0];
  if (city) return <Navigate replace to={`/cities/${city.id}`} />;
  return <MapScreen map={<StateMessage kind="empty" text={t('state.empty')} />} />;
}

export function CityPage() {
  const { cityId = '' } = useParams();
  const { t } = useTranslation();
  const cities = useCities();
  const districts = useDistricts(cityId);
  const state = useQueryState([cities, districts]);
  if (state) return <MapScreen map={state} />;
  const city = cities.data?.find(({ id }) => id === cityId);
  if (!city || !districts.data) {
    return <MapScreen map={<StateMessage kind="error" text={t('state.notFound')} />} />;
  }
  return <CityView city={city} districts={districts.data} />;
}

function CityView({ city, districts }: { city: City; districts: readonly District[] }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const map = (
    <MapOrError key={city.id}>
      {(onError) => (
        <CityMap
          tilesUrl={city.tilesUrl}
          bbox={city.bbox}
          locale={toLocale(i18n.language)}
          label={t('city.map')}
          onDistrictSelect={(id) => void navigate(`/cities/${city.id}/districts/${id}`)}
          onError={onError}
        />
      )}
    </MapOrError>
  );
  return (
    <MapScreen map={map}>
      <CityPanel city={city} districts={districts} />
    </MapScreen>
  );
}

export function DistrictPage() {
  const { cityId = '', districtId } = useParams();
  const { t } = useTranslation();
  const districts = useDistricts(cityId);
  const state = useQueryState([districts]);
  if (state) return <MapScreen map={state} />;
  const district = districts.data?.find(({ id }) => id === districtId);
  if (!district) {
    return <MapScreen map={<StateMessage kind="error" text={t('state.notFound')} />} />;
  }
  const map = (
    <MapOrError key={district.id}>
      {(onError) => (
        <DistrictMap
          tilesUrl={district.tilesUrl}
          bbox={district.bbox}
          label={t('district.map')}
          onError={onError}
        />
      )}
    </MapOrError>
  );
  return (
    <MapScreen map={map}>
      <DistrictPanel district={district} />
    </MapScreen>
  );
}

export function NotFoundPage() {
  const { t } = useTranslation();
  return <MapScreen map={<StateMessage kind="error" text={t('state.notFound')} />} />;
}
