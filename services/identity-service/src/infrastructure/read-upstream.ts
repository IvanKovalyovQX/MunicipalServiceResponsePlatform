import { ProblemError } from '@msrp/service-kit';

const TIMEOUT_MS = 3_000;
/** The gateway gives up after 5 seconds. This is for everything that one request reads in turn. */
const TOGETHER_MS = 4_000;
export const readingLimit = () => AbortSignal.timeout(TOGETHER_MS);

export const upstreamUnavailable = () =>
  new ProblemError(502, 'UPSTREAM_UNAVAILABLE', 'City data is temporarily unavailable');

/** A page or list of another service. Null on 404; 502 when there is no usable answer. */
export async function readUpstream<T>(
  url: string,
  headers: Readonly<Record<string, string>> = {},
  { until, redirect }: { until?: AbortSignal | undefined; redirect?: 'error' } = {},
): Promise<{ items: T[]; nextCursor?: string | null } | null> {
  try {
    const own = AbortSignal.timeout(TIMEOUT_MS);
    const signal = until ? AbortSignal.any([own, until]) : own;
    const res = await fetch(url, { headers, signal, ...(redirect && { redirect }) });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Unexpected status ${res.status}`);
    const body = (await res.json()) as { items?: unknown } | null;
    if (!Array.isArray(body?.items)) throw new Error('Unexpected body');
    return body as { items: T[]; nextCursor?: string | null };
  } catch {
    throw upstreamUnavailable();
  }
}
