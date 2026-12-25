import type { CityPage, GeoObject } from '@msrp/contracts';
import type { Geo, PublishedCity } from '../application/ports.ts';
import { call } from './http-call.ts';

/** The public API of geo-service: it shows only published cities and their objects. */
export class HttpGeo implements Geo {
  constructor(private readonly baseUrl: string) {}

  async object(id: string, limitMs: number): Promise<GeoObject | null> {
    const { status, body } = await call(`${this.baseUrl}/api/v1/objects/${id}`, {
      ...{ dependency: 'geo', limitMs, accept: [200, 404] },
    });
    return status === 200 ? (body as GeoObject) : null;
  }

  async publishedCities(limitMs: number): Promise<PublishedCity[]> {
    const cities: PublishedCity[] = [];
    const endsAt = performance.now() + limitMs;
    let cursor: string | null = null;
    do {
      const from: string = cursor === null ? '' : `&cursor=${encodeURIComponent(cursor)}`;
      const { body } = await call(`${this.baseUrl}/api/v1/cities?limit=100${from}`, {
        ...{ dependency: 'geo', accept: [200] },
        limitMs: Math.max(1, endsAt - performance.now()),
      });
      const page = body as CityPage;
      cities.push(...page.items.map(({ id, timezone }) => ({ id, timezone })));
      cursor = page.nextCursor;
    } while (cursor !== null);
    return cities;
  }
}
