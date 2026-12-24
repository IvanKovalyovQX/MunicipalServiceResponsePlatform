import { useTranslation } from '@msrp/i18n';
import { StateMessage } from '@msrp/ui';
import { Navigate } from 'react-router';
import { DataState, NotFound, useCities } from './map-data.tsx';
import { MapScreen } from './map-screen.tsx';

export function HomePage() {
  const { t } = useTranslation();
  const cities = useCities();
  if (cities.status !== 'ready') return <MapScreen map={<DataState value={cities} />} />;
  const defaultId: unknown = import.meta.env.VITE_DEFAULT_CITY_ID;
  const city = cities.data.find(({ id }) => id === defaultId) ?? cities.data[0];
  if (city) return <Navigate replace to={`/cities/${city.id}`} />;
  return <MapScreen map={<StateMessage kind="empty" text={t('state.empty')} />} />;
}

export const NotFoundPage = () => <MapScreen map={<NotFound />} />;
