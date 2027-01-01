import type { CityPage, GeoObject } from '@msrp/contracts';
import { isCities, type CityState } from '@msrp/contracts/internal';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { OutageError, type Geo, type PublishedCity } from '../application/ports.ts';
import { call } from './http-call.ts';

/** The public API of geo-service shows only published cities and their objects. */
export class HttpGeo implements Geo {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
  ) {}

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

  /** The internal list. An answer that is not one is an outage, never a list without cities. */
  async allCities(limitMs: number): Promise<CityState[]> {
    const { body } = await call(`${this.baseUrl}/internal/cities`, {
      ...{ dependency: 'geo', limitMs, accept: [200] },
      headers: { [SERVICE_TOKEN_HEADER]: this.token },
    });
    if (!isCities(body)) throw new OutageError('geo', new Error('not a list of cities'));
    return body.items;
  }
}
