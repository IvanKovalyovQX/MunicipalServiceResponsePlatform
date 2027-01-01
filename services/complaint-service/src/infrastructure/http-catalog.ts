import type { CityFilters, CityUnit, CityUnits, SubmissionRules } from '@msrp/contracts/internal';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import type { Catalog } from '../application/ports.ts';
import { call } from './http-call.ts';

export class HttpCatalog implements Catalog {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
  ) {}

  /** A city that the catalog does not know is an outage: it reads new ones within minutes. */
  async rules(
    route: { cityId: string; categoryId: string; districtId: string },
    limitMs: number,
  ): Promise<SubmissionRules> {
    const { cityId, categoryId, districtId } = route;
    const query = new URLSearchParams({ categoryId, districtId });
    const url = `${this.baseUrl}/internal/cities/${cityId}/submission-rules?${query.toString()}`;
    const { body } = await this.get(url, limitMs, [200]);
    return body as SubmissionRules;
  }

  async units(cityId: string, limitMs: number): Promise<CityUnit[] | null> {
    const url = `${this.baseUrl}/internal/cities/${cityId}/units`;
    const { status, body } = await this.get(url, limitMs, [200, 404]);
    return status === 200 ? (body as CityUnits).items : null;
  }

  async filters(cityId: string, limitMs: number): Promise<CityFilters | null> {
    const url = `${this.baseUrl}/internal/cities/${cityId}/filters`;
    const { status, body } = await this.get(url, limitMs, [200, 404]);
    return status === 200 ? (body as CityFilters) : null;
  }

  private get(url: string, limitMs: number, accept: number[]) {
    const headers = { [SERVICE_TOKEN_HEADER]: this.token };
    return call(url, { dependency: 'catalog', limitMs, accept, headers });
  }
}
