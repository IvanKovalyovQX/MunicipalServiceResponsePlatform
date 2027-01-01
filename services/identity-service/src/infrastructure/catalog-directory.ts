import type { CityUnit } from '@msrp/contracts/internal';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import type { KnownUnits } from '../domain/staff-units.ts';
import { readUpstream } from './read-upstream.ts';

/** The units of catalog-service, active or not. */
export interface CatalogDirectory {
  /** Current data for decisions. Empty for a city that the catalog does not know. */
  units(cityId: string, until?: AbortSignal): Promise<readonly CityUnit[]>;
  /** For a screen: the last answer when the catalog cannot be asked. Never fails. */
  unitsForDisplay(cityId: string): Promise<KnownUnits>;
}

export class HttpCatalogDirectory implements CatalogDirectory {
  private readonly lastAnswers = new Map<string, readonly CityUnit[]>();

  constructor(
    private readonly baseUrl: string,
    private readonly serviceToken: string,
  ) {}

  async units(cityId: string, until?: AbortSignal): Promise<readonly CityUnit[]> {
    const url = `${this.baseUrl}/internal/cities/${encodeURIComponent(cityId)}/units`;
    const headers = { [SERVICE_TOKEN_HEADER]: this.serviceToken };
    const found = await readUpstream<CityUnit>(url, headers, { until });
    // Unknown cities are not remembered: anyone can ask for any number of them.
    if (found) this.lastAnswers.set(cityId, found.items);
    else this.lastAnswers.delete(cityId);
    return found?.items ?? [];
  }

  async unitsForDisplay(cityId: string): Promise<KnownUnits> {
    try {
      return { units: await this.units(cityId), isCurrent: true };
    } catch {
      return { units: this.lastAnswers.get(cityId) ?? [], isCurrent: false };
    }
  }
}
