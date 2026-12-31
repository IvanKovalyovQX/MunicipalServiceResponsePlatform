import type { CityStructure } from '@msrp/contracts/internal';
import { isUuid, SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import type { CatalogDirectory } from '../application/city-structure.ts';

/** The gateway gives up after 5 seconds. geo-service is asked at the same time. */
const TIMEOUT_MS = 2_000;

/** `code` is what the log shows. */
class CatalogError extends Error {
  constructor(
    readonly code: string,
    options?: ErrorOptions,
  ) {
    super(code, options);
  }
}

type Fields = Readonly<Record<string, unknown>>;
const isRecord = (value: unknown): value is Fields => typeof value === 'object' && value !== null;
const isListOf = (value: unknown, isItem: (item: Fields) => boolean) =>
  Array.isArray(value) && value.every((item) => isRecord(item) && isItem(item));
const isPart = ({ id, name, active }: Fields) =>
  isUuid(id) &&
  isRecord(name) &&
  typeof name.uk === 'string' &&
  typeof name.en === 'string' &&
  typeof active === 'boolean';
/** Nothing stands in for a threshold: without it no unit can be judged. */
const isThreshold = (value: unknown) =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 99;
const isUnit = ({ id, departmentId, districtId, overdueThresholdPercent }: Fields) =>
  [id, departmentId, districtId].every(isUuid) && isThreshold(overdueThresholdPercent);
const isStructure = (value: unknown): value is CityStructure =>
  isRecord(value) &&
  isListOf(value.districts, isPart) &&
  isListOf(value.departments, isPart) &&
  isListOf(value.units, isUnit);

/** The internal read of catalog-service. */
export class HttpCatalog implements CatalogDirectory {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
  ) {}

  async structureOf(cityId: string): Promise<CityStructure> {
    const url = new URL(`/internal/cities/${encodeURIComponent(cityId)}/structure`, this.baseUrl);
    let body: unknown;
    try {
      const response = await fetch(url, {
        headers: { accept: 'application/json', [SERVICE_TOKEN_HEADER]: this.token },
        // Holds for the body too.
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.status !== 200) {
        await response.body?.cancel();
        throw new CatalogError(`CATALOG_${response.status}`);
      }
      body = await response.json();
    } catch (cause) {
      if (cause instanceof CatalogError) throw cause;
      throw new CatalogError('CATALOG_UNAVAILABLE', { cause });
    }
    if (!isStructure(body)) throw new CatalogError('CATALOG_NOT_VALID');
    return body;
  }
}
