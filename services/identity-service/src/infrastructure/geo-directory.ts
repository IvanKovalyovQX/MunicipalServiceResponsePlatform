import type { City, CityRef } from '@msrp/contracts';
import { readUpstream } from './read-upstream.ts';

/** The published cities of geo-service. */
export interface GeoDirectory {
  /** Current data for decisions. Null when the city is not published. */
  city(cityId: string): Promise<CityRef | null>;
  /** For names on a screen: may be a few minutes old, and works while geo-service is down. */
  cityForDisplay(cityId: string): Promise<CityRef | null>;
}

const DISPLAY_CACHE_MS = 5 * 60_000;

export class HttpGeoDirectory implements GeoDirectory {
  private readonly cache = new Map<string, { value: CityRef; at: number }>();

  constructor(private readonly baseUrl: string) {}

  async city(cityId: string): Promise<CityRef | null> {
    const found = await this.find(cityId);
    if (!found) {
      // Not remembered: anyone can ask for any number of unknown IDs.
      this.cache.delete(cityId);
      return null;
    }
    const value = { id: found.id, name: found.name };
    this.cache.set(cityId, { value, at: performance.now() });
    return value;
  }

  async cityForDisplay(cityId: string): Promise<CityRef | null> {
    const cached = this.cache.get(cityId);
    if (cached && performance.now() - cached.at < DISPLAY_CACHE_MS) return cached.value;
    try {
      return await this.city(cityId);
    } catch (error) {
      if (cached) return cached.value;
      throw error;
    }
  }

  private async find(cityId: string): Promise<City | undefined> {
    let cursor: string | null = null;
    do {
      const query: string = cursor ? `&cursor=${encodeURIComponent(cursor)}` : '';
      const page = await readUpstream<City>(`${this.baseUrl}/api/v1/cities?limit=100${query}`);
      const found = page?.items.find(({ id }) => id === cityId);
      if (found) return found;
      cursor = page?.nextCursor ?? null;
    } while (cursor);
    return undefined;
  }
}
