import type { City, CityRef, District, Unit } from '@msrp/contracts';
import { ProblemError } from '@msrp/service-kit';
import { unitsOf } from '../domain/units.ts';

export interface CityUnits {
  readonly city: CityRef;
  readonly units: readonly Unit[];
}

/** Cities and districts of geo-service, and the units derived from them (D-02). */
export interface GeoDirectory {
  /** Current data for decisions. Null when the city is not published. */
  cityUnits(cityId: string): Promise<CityUnits | null>;
  /** For names on a screen: may be a few minutes old, and works while geo-service is down. */
  cityUnitsForDisplay(cityId: string): Promise<CityUnits | null>;
}

const TIMEOUT_MS = 3_000;
const DISPLAY_CACHE_MS = 5 * 60_000;

interface PageOf<T> {
  readonly items: T[];
  readonly nextCursor: string | null;
}

export class HttpGeoDirectory implements GeoDirectory {
  private readonly cache = new Map<string, { value: CityUnits; at: number }>();

  constructor(private readonly baseUrl: string) {}

  async cityUnits(cityId: string): Promise<CityUnits | null> {
    // Together, so that one timeout is the longest wait: the gateway gives up after 5 seconds.
    const [districts, cities] = await Promise.all([
      this.all<District>(`/cities/${encodeURIComponent(cityId)}/districts`),
      this.all<City>('/cities'),
    ]);
    const city = cities?.find(({ id }) => id === cityId);
    if (!districts || !city) {
      // Not remembered: anyone can ask for any number of unknown IDs.
      this.cache.delete(cityId);
      return null;
    }
    const value = { city: { id: city.id, name: city.name }, units: unitsOf(districts) };
    this.cache.set(cityId, { value, at: performance.now() });
    return value;
  }

  async cityUnitsForDisplay(cityId: string): Promise<CityUnits | null> {
    const cached = this.cache.get(cityId);
    if (cached && performance.now() - cached.at < DISPLAY_CACHE_MS) return cached.value;
    try {
      return await this.cityUnits(cityId);
    } catch (error) {
      if (cached) return cached.value;
      throw error;
    }
  }

  /** Null on 404. */
  private async all<T>(path: string): Promise<T[] | null> {
    const items: T[] = [];
    let cursor: string | null = null;
    try {
      do {
        const query: string = cursor ? `&cursor=${encodeURIComponent(cursor)}` : '';
        const res = await fetch(`${this.baseUrl}/api/v1${path}?limit=100${query}`, {
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`geo-service responded with ${res.status}`);
        const page = (await res.json()) as PageOf<T>;
        items.push(...page.items);
        cursor = page.nextCursor;
      } while (cursor);
    } catch {
      throw new ProblemError(502, 'UPSTREAM_UNAVAILABLE', 'City data is temporarily unavailable');
    }
    return items;
  }
}
