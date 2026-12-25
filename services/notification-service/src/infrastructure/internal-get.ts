import { CORRELATION_HEADER, SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { DeliveryError } from '../domain/delivery-error.ts';

export interface InternalApi {
  readonly baseUrl: string;
  readonly token: string;
  readonly timeoutMs?: number;
}

/**
 * The body of an internal answer, or null for 410: do not send. Everything else is a failed
 * attempt, also 404, which comes from a wrong address or an older release. Paths and answers hold
 * personal data, so nothing here logs them or puts them in an error. `name` is used in the code.
 */
export async function getInternal(
  { baseUrl, token, timeoutMs = 5_000 }: InternalApi,
  { name, path, correlationId }: { name: string; path: string; correlationId: string },
): Promise<unknown> {
  let status: number;
  try {
    const response = await fetch(new URL(path, baseUrl), {
      headers: {
        accept: 'application/json',
        [SERVICE_TOKEN_HEADER]: token,
        [CORRELATION_HEADER]: correlationId,
      },
      // A redirect would send the credential to another address.
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });
    ({ status } = response);
    if (status === 200) return await response.json();
    await response.body?.cancel();
  } catch (cause) {
    throw new DeliveryError(`${name}_UNAVAILABLE`, { cause });
  }
  if (status === 410) return null;
  throw new DeliveryError(`${name}_${status}`);
}
