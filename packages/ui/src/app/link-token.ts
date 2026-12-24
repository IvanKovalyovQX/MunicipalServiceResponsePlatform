import { useSyncExternalStore } from 'react';

/** The one-time token of an emailed link: `#t=…`. */
export function tokenFromHash(hash: string): string | undefined {
  return new URLSearchParams(hash.replace(/^#/, '')).get('t') ?? undefined;
}

let token: string | undefined;
const listeners = new Set<() => void>();

/**
 * Takes the token out of the address bar and the history, and keeps it in memory only. Call it once
 * before the router starts. Another link opened in the same tab changes just the fragment, which
 * does not reload the page.
 */
export function watchLinkToken(): void {
  const take = () => {
    const found = tokenFromHash(location.hash);
    if (found === undefined) return;
    token = found;
    history.replaceState(history.state, '', location.pathname + location.search);
    listeners.forEach((notify) => notify());
  };
  take();
  addEventListener('hashchange', take);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useLinkToken = () => useSyncExternalStore(subscribe, () => token);
