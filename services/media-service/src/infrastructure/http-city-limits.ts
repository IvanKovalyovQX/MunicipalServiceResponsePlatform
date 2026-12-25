import type { FileLimits } from '@msrp/contracts/internal';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { OutageError, type CityLimits } from '../application/ports.ts';

/** Shorter than the wait of the gateway, so that a person gets a clear answer. */
const TIMEOUT_MS = 3_000;

export class HttpCityLimits implements CityLimits {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
  ) {}

  /** Never replaced by a built-in value when the catalog does not answer (DF-13). */
  async of(cityId: string): Promise<FileLimits | null> {
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}/internal/cities/${cityId}/file-limits`, {
        headers: { [SERVICE_TOKEN_HEADER]: this.token },
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.status === 404) return null;
      if (response.status === 200) return (await response.json()) as FileLimits;
    } catch (error) {
      throw new OutageError('catalog', error);
    }
    throw new OutageError('catalog');
  }
}
