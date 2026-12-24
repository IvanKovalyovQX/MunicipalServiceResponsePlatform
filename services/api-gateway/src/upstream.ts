import { CORRELATION_HEADER, ProblemError } from '@msrp/service-kit';

export interface UpstreamRequest {
  readonly path: string;
  readonly query: string;
  readonly correlationId: string;
}

export interface ForwardRequest extends UpstreamRequest {
  readonly method: string;
  /** Headers chosen by the gateway. Client headers are never passed on as they are. */
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: string;
}

export interface UpstreamResponse {
  readonly status: number;
  readonly contentType: string;
  readonly body: string;
  /** Only the headers in `PASSED_HEADERS`, and only when the upstream sent one of them. */
  readonly headers?: Readonly<Record<string, string>>;
  readonly setCookie?: readonly string[];
}

/** Read access, enough for public map data. */
export interface ReadUpstream {
  get(request: UpstreamRequest): Promise<UpstreamResponse>;
}

export interface Upstream extends ReadUpstream {
  send(request: ForwardRequest): Promise<UpstreamResponse>;
}

const TIMEOUT_MS = 5_000;
const PASSED_HEADERS = ['location', 'retry-after', 'cache-control'];
const PROBLEM = 'application/problem+json';
const unavailable = () =>
  new ProblemError(502, 'UPSTREAM_UNAVAILABLE', 'Service is temporarily unavailable');

/** Our services say 501 and 503 on purpose. Any other server error is hidden behind a 502. */
const isDeliberate = ({ status, contentType }: UpstreamResponse) =>
  (status === 501 || status === 503) && contentType.startsWith(PROBLEM);

export class HttpUpstream implements Upstream {
  constructor(private readonly baseUrl: string) {}

  get(request: UpstreamRequest): Promise<UpstreamResponse> {
    return this.call({ ...request, method: 'GET' }, 'error');
  }

  send(request: ForwardRequest): Promise<UpstreamResponse> {
    return this.call(request, 'manual');
  }

  private async call(
    { method, path, query, correlationId, headers, body }: ForwardRequest,
    redirect: 'error' | 'manual',
  ): Promise<UpstreamResponse> {
    let response: UpstreamResponse;
    try {
      const res = await fetch(`${this.baseUrl}${path}${query}`, {
        method,
        headers: { ...headers, [CORRELATION_HEADER]: correlationId },
        body,
        redirect,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const passed = PASSED_HEADERS.flatMap((name) => {
        const value = res.headers.get(name);
        return value === null ? [] : [[name, value] as const];
      });
      const setCookie = res.headers.getSetCookie();
      response = {
        status: res.status,
        contentType: res.headers.get('content-type') ?? 'application/json',
        body: await res.text(),
        ...(passed.length > 0 ? { headers: Object.fromEntries(passed) } : {}),
        ...(setCookie.length > 0 ? { setCookie } : {}),
      };
    } catch {
      throw unavailable();
    }
    if (response.status >= 500 && !isDeliberate(response)) throw unavailable();
    return response;
  }
}
