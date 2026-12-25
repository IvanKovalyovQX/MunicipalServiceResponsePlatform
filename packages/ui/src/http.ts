import type { FieldError, Problem, ProblemCode } from '@msrp/contracts';

export interface ApiErrorDetails {
  readonly errors?: readonly FieldError[];
  /** Seconds, from `Retry-After`. */
  readonly retryAfter?: number;
}

export class ApiError extends Error {
  readonly errors: readonly FieldError[];
  readonly retryAfter: number | undefined;

  constructor(
    readonly status: number,
    readonly code: ProblemCode | undefined,
    details: ApiErrorDetails = {},
  ) {
    super(`API responded with ${status}`);
    this.errors = details.errors ?? [];
    this.retryAfter = details.retryAfter;
  }
}

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RequestOptions {
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: object;
  readonly signal?: AbortSignal;
}

export interface PageOf<T> {
  readonly items: T[];
  readonly nextCursor: string | null;
}

async function toError(res: Response): Promise<ApiError> {
  const problem = (await res.json().catch(() => null)) as Partial<Problem> | null;
  const seconds = Number(res.headers.get('retry-after') ?? '');
  return new ApiError(res.status, problem?.code, {
    errors: problem?.errors,
    retryAfter: seconds > 0 ? seconds : undefined,
  });
}

/** Requests to the public API. Each application adds the operations that it uses. */
export class HttpClient {
  constructor(
    private readonly origin = '',
    /** Called when the API no longer accepts the session. */
    private readonly onSessionEnded?: () => void,
    /** Called when the API has done what was asked. */
    private readonly onSuccess?: (method: Method, path: string) => void,
  ) {}

  protected async json<T>(method: Method, path: string, options?: RequestOptions): Promise<T> {
    return (await (await this.request(method, path, options)).json()) as T;
  }

  /** For operations whose answer has no body. */
  protected async send(method: Method, path: string, body?: object): Promise<void> {
    await this.request(method, path, { body });
  }

  /** Reads every page of a list. */
  protected async all<T>(path: string, signal?: AbortSignal): Promise<T[]> {
    const items: T[] = [];
    let cursor: string | null = null;
    do {
      const separator = path.includes('?') ? '&' : '?';
      const query: string = cursor ? `${separator}cursor=${encodeURIComponent(cursor)}` : '';
      const page: PageOf<T> = await this.json('GET', `${path}${query}`, { signal });
      items.push(...page.items);
      cursor = page.nextCursor;
    } while (cursor);
    return items;
  }

  private async request(
    method: Method,
    path: string,
    { body, signal, headers: extra }: RequestOptions = {},
  ): Promise<Response> {
    const headers: Record<string, string> = { ...extra };
    if (method !== 'GET') headers['x-msrp-csrf'] = '1';
    if (body) headers['content-type'] = 'application/json';
    const res = await fetch(`${this.origin}/api/v1${path}`, {
      method,
      headers,
      signal,
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (res.ok) {
      this.onSuccess?.(method, path);
      return res;
    }
    const error = await toError(res);
    if (error.code === 'UNAUTHENTICATED') this.onSessionEnded?.();
    throw error;
  }
}
