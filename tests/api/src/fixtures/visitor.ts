import { randomBytes } from 'node:crypto';
import { expect, request, type APIRequestContext, type APIResponse } from '@playwright/test';
import { url } from '../../stack/env.ts';
import { remember } from './secrets.ts';

export type App = 'citizenWeb' | 'servicePortal' | 'adminPanel';
export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** One browser of one person: its own cookies and its own network address. */
export class Visitor {
  private constructor(readonly api: APIRequestContext) {}

  static async open(app: App = 'citizenWeb'): Promise<Visitor> {
    const [a, b, c] = randomBytes(3);
    const api = await request.newContext({
      baseURL: url('gateway'),
      extraHTTPHeaders: {
        origin: url(app),
        'x-msrp-csrf': '1',
        'x-forwarded-for': `10.${a}.${b}.${c}`,
      },
    });
    return new Visitor(api);
  }

  async call(
    method: Method,
    path: string,
    data?: object,
    expected?: number,
    headers?: Record<string, string>,
  ): Promise<APIResponse> {
    const response = await this.api.fetch(`/api/v1${path}`, {
      method,
      headers,
      maxRedirects: 0,
      ...(data ? { data } : {}),
    });
    if (expected !== undefined) {
      expect(response.status(), `${method} ${path}: ${await response.text()}`).toBe(expected);
    }
    for (const { value } of (await this.api.storageState()).cookies) remember('cookie', value);
    return response;
  }

  get = (path: string, expected?: number) => this.call('GET', path, undefined, expected);
  post = (path: string, data: object = {}, expected?: number) =>
    this.call('POST', path, data, expected);

  async json<T>(response: Promise<APIResponse>): Promise<T> {
    return (await (await response).json()) as T;
  }

  async cookie(name: string): Promise<string | undefined> {
    return (await this.api.storageState()).cookies.find((cookie) => cookie.name === name)?.value;
  }
}
