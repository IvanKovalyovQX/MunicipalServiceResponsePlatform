import type { CityDirectory } from '../application/city-zones.ts';

/** For all pages together: the gateway gives up after 5 seconds. */
const TIMEOUT_MS = 2_000;

/** `code` is what the log shows. */
class CitiesError extends Error {
  constructor(
    readonly code: string,
    options?: ErrorOptions,
  ) {
    super(code, options);
  }
}

interface CityZone {
  readonly id: string;
  readonly timezone: string;
}
const isCityZone = (value: unknown): value is CityZone => {
  const { id, timezone } = (value ?? {}) as { id?: unknown; timezone?: unknown };
  return typeof id === 'string' && typeof timezone === 'string';
};

/** The public list of cities of geo-service. */
export class HttpCities implements CityDirectory {
  constructor(private readonly baseUrl: string) {}

  async timeZones(): Promise<ReadonlyMap<string, string>> {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    const zones = new Map<string, string>();
    let cursor: string | null = null;
    do {
      const page = await this.page(cursor, signal);
      for (const { id, timezone } of page.items) zones.set(id, timezone);
      cursor = page.nextCursor;
    } while (cursor !== null);
    return zones;
  }

  private async page(cursor: string | null, signal: AbortSignal) {
    const url = new URL('/api/v1/cities', this.baseUrl);
    url.searchParams.set('limit', '100');
    if (cursor) url.searchParams.set('cursor', cursor);
    let body: unknown;
    try {
      const response = await fetch(url, { headers: { accept: 'application/json' }, signal });
      if (response.status !== 200) {
        await response.body?.cancel();
        throw new CitiesError(`CITIES_${response.status}`);
      }
      body = await response.json();
    } catch (cause) {
      if (cause instanceof CitiesError) throw cause;
      throw new CitiesError('CITIES_UNAVAILABLE', { cause });
    }
    const { items, nextCursor } = (body ?? {}) as { items?: unknown; nextCursor?: unknown };
    const isEnd = nextCursor === null;
    // The same page again would go on until the time limit.
    const isNext = typeof nextCursor === 'string' && nextCursor !== '' && nextCursor !== cursor;
    if (!Array.isArray(items) || !items.every(isCityZone) || !(isEnd || isNext)) {
      throw new CitiesError('CITIES_NOT_VALID');
    }
    return { items, nextCursor };
  }
}
