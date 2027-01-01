import { ProblemError } from '@msrp/service-kit';

/** The gateway gives up after 5 seconds, and lookups run in parallel. */
const TIMEOUT_MS = 3_000;

export const upstreamUnavailable = () =>
  new ProblemError(502, 'UPSTREAM_UNAVAILABLE', 'City data is temporarily unavailable');

/** A page or list of another service. Null on 404; 502 when there is no usable answer. */
export async function readUpstream<T>(
  url: string,
  headers: Readonly<Record<string, string>> = {},
): Promise<{ items: T[]; nextCursor?: string | null } | null> {
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Unexpected status ${res.status}`);
    const body = (await res.json()) as { items?: unknown } | null;
    if (!Array.isArray(body?.items)) throw new Error('Unexpected body');
    return body as { items: T[]; nextCursor?: string | null };
  } catch {
    throw upstreamUnavailable();
  }
}
