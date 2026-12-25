import type { SubmissionRules } from '@msrp/contracts/internal';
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
    const headers = { [SERVICE_TOKEN_HEADER]: this.token };
    const { body } = await call(url, { dependency: 'catalog', limitMs, accept: [200], headers });
    return body as SubmissionRules;
  }
}
