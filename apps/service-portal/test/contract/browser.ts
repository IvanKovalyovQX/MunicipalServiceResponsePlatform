import { afterEach, beforeEach, vi } from 'vitest';

/** The browser adds these headers by itself. Node.js does not, so the contract tests do. */
export function actAsBrowser(origin: string): { cookie?: string } {
  const browser: { cookie?: string } = {};
  const realFetch = globalThis.fetch;
  beforeEach(() => {
    delete browser.cookie;
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      const headers = new Headers(init.headers);
      if (init.method !== 'GET') headers.set('origin', origin);
      if (browser.cookie) headers.set('cookie', browser.cookie);
      return realFetch(url, { ...init, headers });
    });
  });
  afterEach(() => vi.unstubAllGlobals());
  return browser;
}
