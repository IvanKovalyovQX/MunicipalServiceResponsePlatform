import { isCities } from '@msrp/contracts/internal';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import type { CityDirectory } from '../application/city-zones.ts';

/** The gateway gives up after 5 seconds. */
const TIMEOUT_MS = 2_000;

/** `code` is what the log shows. */
class CitiesError extends Error {
  constructor(
    readonly code: string,
    options?: ErrorOptions,
  ) {
    super(code, options);
  }
}

/** The internal list of geo-service: every city, also a disabled one. */
export class HttpCities implements CityDirectory {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
  ) {}

  async timeZones(): Promise<ReadonlyMap<string, string>> {
    let body: unknown;
    try {
      const response = await fetch(new URL('/internal/cities', this.baseUrl), {
        headers: { accept: 'application/json', [SERVICE_TOKEN_HEADER]: this.token },
        // Holds for the body too.
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.status !== 200) {
        await response.body?.cancel();
        throw new CitiesError(`CITIES_${response.status}`);
      }
      body = await response.json();
    } catch (cause) {
      if (cause instanceof CitiesError) throw cause;
      throw new CitiesError('CITIES_UNAVAILABLE', { cause });
    }
    if (!isCities(body)) throw new CitiesError('CITIES_NOT_VALID');
    return new Map(body.items.map(({ id, timezone }) => [id, timezone]));
  }
}
