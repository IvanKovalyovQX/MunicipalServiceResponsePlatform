import type { City, District, KnownCity, PreparedCity } from '../domain/map.ts';
import type { Page, PageRequest } from '../domain/page.ts';

/** Read access to published map data. */
export interface MapCatalog {
  listCities(request: PageRequest): Promise<Page<City>>;
  /** Null when the city does not exist, is disabled or has no published map. */
  listDistricts(cityId: string, request: PageRequest): Promise<Page<District> | null>;
  /** Every city, also disabled ones and those without a map. */
  allCities(): Promise<KnownCity[]>;
  /** Cities that have a map and were never open, with what is active there, of one moment. */
  preparedCities(): Promise<PreparedCity[]>;
  ping(): Promise<void>;
}

export const MAP_CATALOG = Symbol('MapCatalog');
