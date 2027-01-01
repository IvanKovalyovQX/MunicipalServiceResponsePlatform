import { Navigate } from 'react-router';
import { NoCityState, NotFound, useCities } from './map-data.tsx';
import { MapScreen } from './map-screen.tsx';

export function HomePage() {
  const cities = useCities();
  const known = cities.status === 'ready' ? cities.data : [];
  const defaultId: unknown = import.meta.env.VITE_DEFAULT_CITY_ID;
  const city = known.find(({ id }) => id === defaultId) ?? known[0];
  if (city) return <Navigate replace to={`/cities/${city.id}`} />;
  return <MapScreen map={<NoCityState cities={cities} />} />;
}

export const NotFoundPage = () => <MapScreen map={<NotFound />} />;
