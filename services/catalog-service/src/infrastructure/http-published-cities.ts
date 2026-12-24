import type { PublishedCities } from '../application/catalog.ts';
import {
  IncompleteReadError,
  readCityId,
  readDistrict,
  readPage,
  requireDistinct,
  type PublishedDistrict,
} from '../domain/published.ts';

const TIMEOUT_MS = 3_000;
/** 10,000 rows. More means that the cursor never ends. */
const MAX_PAGES = 100;

/** The public API of geo-service. */
export class HttpPublishedCities implements PublishedCities {
  constructor(private readonly baseUrl: string) {}

  async cityIds(): Promise<string[]> {
    const ids = await this.all('/cities', readCityId);
    requireDistinct(ids);
    return ids;
  }

  async districts(cityId: string): Promise<PublishedDistrict[]> {
    const districts = await this.all(`/cities/${cityId}/districts`, readDistrict);
    requireDistinct(districts.map(({ id }) => id));
    return districts;
  }

  private async all<T>(path: string, read: (item: unknown) => T): Promise<T[]> {
    const items: T[] = [];
    let cursor: string | null = null;
    for (let count = 0; count < MAX_PAGES; count += 1) {
      const query: string = cursor === null ? '' : `&cursor=${encodeURIComponent(cursor)}`;
      const page = readPage(await this.get(`${path}?limit=100${query}`));
      items.push(...page.items.map(read));
      cursor = page.nextCursor;
      if (cursor === null) return items;
    }
    throw new IncompleteReadError('INVALID');
  }

  private async get(path: string): Promise<unknown> {
    let status: number;
    let body: string;
    try {
      const res = await fetch(`${this.baseUrl}/api/v1${path}`, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      status = res.status;
      body = await res.text();
    } catch (error) {
      const isTimeout = error instanceof Error && error.name === 'TimeoutError';
      throw new IncompleteReadError(isTimeout ? 'TIMEOUT' : 'UNREACHABLE');
    }
    if (status !== 200) {
      throw new IncompleteReadError(status === 404 ? 'NOT_FOUND' : 'STATUS', status);
    }
    try {
      return JSON.parse(body) as unknown;
    } catch {
      throw new IncompleteReadError('INVALID');
    }
  }
}
