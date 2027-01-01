import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import type { PublishedCities } from '../application/catalog.ts';
import {
  IncompleteReadError,
  readCityId,
  readDistrict,
  readPage,
  readPreparedCities,
  requireDistinct,
  type PreparedCity,
  type PublishedDistrict,
} from '../domain/published.ts';

const TIMEOUT_MS = 3_000;
/** 10,000 rows. More means that the cursor never ends. */
const MAX_PAGES = 100;

/** The public API of geo-service, and its list of the cities that wait to be opened. */
export class HttpPublishedCities implements PublishedCities {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
  ) {}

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
      const page = readPage(await getJson(`${this.baseUrl}/api/v1${path}?limit=100${query}`));
      items.push(...page.items.map(read));
      cursor = page.nextCursor;
      if (cursor === null) return items;
    }
    throw new IncompleteReadError('INVALID');
  }

  /** With the credential of this service, which must never follow to another address. */
  async preparedCities(): Promise<PreparedCity[]> {
    const headers = { [SERVICE_TOKEN_HEADER]: this.token };
    const url = `${this.baseUrl}/internal/prepared-cities`;
    return readPreparedCities(await getJson(url, { headers, redirect: 'error' }));
  }
}

async function getJson(url: string, init: RequestInit = {}): Promise<unknown> {
  let status: number;
  let body: string;
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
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
