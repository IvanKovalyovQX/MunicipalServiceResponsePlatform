import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import type { HistoryPage, HistorySource } from '../application/ports.ts';

const TIMEOUT_MS = 5_000;

/** `code` is what the log shows. An answer is never part of an error. */
export class HistoryError extends Error {
  constructor(
    readonly code: string,
    options?: ErrorOptions,
  ) {
    super(code, options);
  }
}

function toPage(body: unknown, after: string | null): HistoryPage {
  const { events, next } = (body ?? {}) as { events?: unknown; next?: unknown };
  const isEnd = next === null;
  // The same page again would never end.
  const isNext = typeof next === 'string' && next !== after;
  if (!Array.isArray(events) || !(isEnd || isNext)) throw new HistoryError('HISTORY_NOT_VALID');
  return { events: events as unknown[], next };
}

export class HttpHistory implements HistorySource {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
  ) {}

  async page(after: string | null, stopping?: AbortSignal): Promise<HistoryPage> {
    const url = new URL('/internal/events/complaints', this.baseUrl);
    url.searchParams.set('limit', '500');
    if (after) url.searchParams.set('after', after);
    const limit = AbortSignal.timeout(TIMEOUT_MS);
    let body: unknown;
    try {
      const response = await fetch(url, {
        headers: { accept: 'application/json', [SERVICE_TOKEN_HEADER]: this.token },
        // A redirect would send the credential to another address.
        redirect: 'error',
        signal: stopping ? AbortSignal.any([limit, stopping]) : limit,
      });
      if (response.status !== 200) {
        await response.body?.cancel();
        throw new HistoryError(`HISTORY_${response.status}`);
      }
      body = await response.json();
    } catch (cause) {
      if (cause instanceof HistoryError) throw cause;
      throw new HistoryError('HISTORY_UNAVAILABLE', { cause });
    }
    return toPage(body, after);
  }
}
