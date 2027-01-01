import type { City, CityRef } from '@msrp/contracts';
import { isCities } from '@msrp/contracts/internal';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { readUpstream, upstreamUnavailable } from './read-upstream.ts';

/** The cities of geo-service. */
export interface GeoDirectory {
  /** Current data for decisions. Null when the city is not published. */
  city(cityId: string): Promise<CityRef | null>;
  /**
   * For names on a screen, also of a disabled city: may be a few minutes old, and works while
   * geo-service is down. Null only when it answered without this city.
   */
  cityForDisplay(cityId: string): Promise<CityRef | null>;
}

const DISPLAY_CACHE_MS = 5 * 60_000;

export class HttpGeoDirectory implements GeoDirectory {
  /** For names only. No decision reads it. */
  private readonly names = new Map<string, { value: CityRef; at: number }>();
  private asking: Promise<ReadonlySet<string>> | undefined;

  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
  ) {}

  async city(cityId: string): Promise<CityRef | null> {
    const found = await this.findPublished(cityId);
    if (found) return { id: found.id, name: found.name };
    // It may just have been disabled. The name stays, for when geo-service cannot be asked.
    const known = this.names.get(cityId);
    if (known) known.at = -Infinity;
    return null;
  }

  async cityForDisplay(cityId: string): Promise<CityRef | null> {
    const known = this.names.get(cityId);
    if (known && performance.now() - known.at < DISPLAY_CACHE_MS) return known.value;
    try {
      // Requests that wait at the same time share one question.
      this.asking ??= this.readNames().finally(() => (this.asking = undefined));
      const listed = await this.asking;
      return listed.has(cityId) ? (this.names.get(cityId)?.value ?? null) : null;
    } catch (error) {
      if (known) return known.value;
      throw error;
    }
  }

  /** Remembers every city of the answer. A city that is not in it is not remembered. */
  private async readNames(): Promise<ReadonlySet<string>> {
    const at = performance.now();
    const headers = { [SERVICE_TOKEN_HEADER]: this.token };
    const body = await readUpstream<unknown>(`${this.baseUrl}/internal/cities`, headers);
    // No route is no answer either: it never means that there is no such city.
    if (!isCities(body)) throw upstreamUnavailable();
    this.names.clear();
    for (const { id, name, enabled, timezone } of body.items) {
      this.names.set(id, { value: { id, name, enabled, timezone }, at });
    }
    return new Set(body.items.map(({ id }) => id));
  }

  private async findPublished(cityId: string): Promise<City | undefined> {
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
