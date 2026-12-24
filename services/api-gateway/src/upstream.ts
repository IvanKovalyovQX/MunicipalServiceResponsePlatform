import { CORRELATION_HEADER, ProblemError } from '@msrp/service-kit';

export interface UpstreamRequest {
  readonly path: string;
  readonly query: string;
  readonly correlationId: string;
}

export interface UpstreamResponse {
  readonly status: number;
  readonly contentType: string;
  readonly body: string;
}

export interface Upstream {
  get(request: UpstreamRequest): Promise<UpstreamResponse>;
}

const TIMEOUT_MS = 5_000;
const unavailable = () =>
  new ProblemError(502, 'UPSTREAM_UNAVAILABLE', 'Service is temporarily unavailable');

export class HttpUpstream implements Upstream {
  constructor(private readonly baseUrl: string) {}

  async get({ path, query, correlationId }: UpstreamRequest): Promise<UpstreamResponse> {
    let response: UpstreamResponse;
    try {
      const res = await fetch(`${this.baseUrl}${path}${query}`, {
        headers: { [CORRELATION_HEADER]: correlationId },
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const contentType = res.headers.get('content-type') ?? 'application/json';
      response = { status: res.status, contentType, body: await res.text() };
    } catch {
      throw unavailable();
    }
    if (response.status >= 500) throw unavailable();
    return response;
  }
}
