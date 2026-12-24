import type { City, District, Problem, ProblemCode } from '@msrp/contracts';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ProblemCode | undefined,
  ) {
    super(`API responded with ${status}`);
  }
}

interface PageOf<T> {
  readonly items: T[];
  readonly nextCursor: string | null;
}

export class ApiClient {
  constructor(private readonly origin = '') {}

  listCities(signal?: AbortSignal): Promise<City[]> {
    return this.all<City>('/cities', signal);
  }

  listDistricts(cityId: string, signal?: AbortSignal): Promise<District[]> {
    return this.all<District>(`/cities/${encodeURIComponent(cityId)}/districts`, signal);
  }

  private async all<T>(path: string, signal?: AbortSignal): Promise<T[]> {
    const items: T[] = [];
    let cursor: string | null = null;
    do {
      const query: string = cursor ? `?cursor=${encodeURIComponent(cursor)}` : '';
      const res = await fetch(`${this.origin}/api/v1${path}${query}`, { signal });
      if (!res.ok) {
        const problem = (await res.json().catch(() => null)) as Problem | null;
        throw new ApiError(res.status, problem?.code);
      }
      const page = (await res.json()) as PageOf<T>;
      items.push(...page.items);
      cursor = page.nextCursor;
    } while (cursor);
    return items;
  }
}
