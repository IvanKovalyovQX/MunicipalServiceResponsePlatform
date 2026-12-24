import type { Locale, StaffMe } from '@msrp/contracts';
import { ApiError } from '@msrp/ui/http';
import { QueryClient, useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { PortalApi, usesSession } from './api.ts';
import { toPortalPath, type PortalPath } from './access.ts';
import { phaseAt, SessionClock } from './session-clock.ts';

const ME = ['staff', 'me'];
const SIGNED_IN_KEY = 'msrp.staff-signed-in';
export const SESSION_CHANNEL = 'msrp.staff-session';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failures, error) =>
        failures < 2 && !(error instanceof ApiError && error.status < 500),
      // A list that changes by itself could remove a request while it is being decided.
      refetchOnWindowFocus: false,
    },
  },
});

export const sessionClock = new SessionClock();

/** An ended session is recorded as `null`; the open page then sends the person to sign in. */
const recordEnd = () => queryClient.setQueryData(ME, null);

export const api = new PortalApi('', recordEnd, (method, path) => {
  if (!usesSession(method, path)) return;
  const activeAt = Date.now();
  sessionClock.active(activeAt);
  channel.postMessage({ activeAt });
});

async function loadMe(signal?: AbortSignal): Promise<StaffMe> {
  const me = await api.getMe(signal);
  sessionClock.start(me.session, Date.now());
  return me;
}

/** DF-33: any request extends the session. */
export const extendSession = async () => void (await loadMe());

/**
 * Asks the server, because another tab may have used the session. If nobody answers, the page
 * closes anyway: it must not stay open to whoever comes next.
 */
export async function checkSessionEnd(): Promise<void> {
  try {
    await loadMe(AbortSignal.timeout(10_000));
  } catch {
    // Somebody may have signed in from another tab meanwhile.
    const times = sessionClock.read();
    if (times && phaseAt(times, Date.now()).kind === 'ended') recordEnd();
  }
}

export const useStaffMe = () =>
  useQuery<StaffMe | null>({
    queryKey: ME,
    queryFn: ({ signal }) => loadMe(signal),
    refetchOnMount: 'always',
    // Another tab may have signed out, or the session may have ended.
    refetchOnWindowFocus: 'always',
  });

/** Lists hold names and addresses, so each belongs to the person who may see it. */
export const listKey = (list: 'requests' | 'accounts', staffId: string) => ['staff', list, staffId];

/** All tabs share one cookie, so signing in or out in one tab changes the person in every tab. */
type TabMessage = 'signed-in' | 'signed-out' | { readonly activeAt: number };
const channel = new BroadcastChannel(SESSION_CHANNEL);
channel.onmessage = ({ data }: MessageEvent<TabMessage>) => {
  if (typeof data === 'object') {
    sessionClock.active(data.activeAt);
    return;
  }
  sessionClock.stop();
  if (data === 'signed-out') {
    sessionStorage.removeItem(SIGNED_IN_KEY);
    queryClient.removeQueries({ queryKey: ['staff'], predicate: isList });
    queryClient.setQueryData(ME, null);
  } else {
    queryClient.removeQueries({ queryKey: ['staff'], predicate: isList });
    void queryClient.resetQueries({ queryKey: ME });
  }
};
const isList = ({ queryKey }: { queryKey: readonly unknown[] }) => queryKey[1] !== 'me';

const signedInId = () => queryClient.getQueryData<StaffMe | null>(ME)?.id;

let savingLocale: Promise<unknown> = Promise.resolve();
/** The page has already changed its language. The account only affects later emails. */
export function saveLocale(locale: Locale): void {
  // One after another, so the last choice wins.
  const id = signedInId();
  savingLocale = savingLocale
    .then(async () => {
      // Somebody may sign out or in meanwhile: before the request or before its answer.
      if (id === undefined || signedInId() !== id) return;
      const saved = await api.saveLocale(locale);
      if (signedInId() === id) queryClient.setQueryData(ME, saved);
    })
    .catch(() => undefined);
}

export type SignInNotice = 'expired' | 'step-expired' | 'codes-lost';
const NOTICES: readonly SignInNotice[] = ['expired', 'step-expired', 'codes-lost'];

export const toNotice = (value: string | null) => NOTICES.find((notice) => notice === value);

/** Adds the section to return to, and the reason for asking to sign in. */
export function stepPath(step: string, returnTo: PortalPath, notice?: SignInNotice): string {
  const query = new URLSearchParams();
  if (returnTo !== '/') query.set('returnTo', returnTo);
  if (notice) query.set('notice', notice);
  return query.size > 0 ? `${step}?${query}` : step;
}

export const returnPathOf = (search: string) =>
  toPortalPath(new URLSearchParams(search).get('returnTo'));

/** Called when a protected page opens, also in a tab where nobody typed a password. */
export const markSignedIn = () => sessionStorage.setItem(SIGNED_IN_KEY, '1');

/** True if this tab was signed in and nobody signed out: then the session has expired. */
export const wasSignedIn = () => sessionStorage.getItem(SIGNED_IN_KEY) !== null;

/** Opens the portal after the second factor. */
export function useEnterPortal(returnTo: PortalPath) {
  const navigate = useNavigate();
  return async (me: StaffMe) => {
    // Lists of a person who was signed in here before must not appear.
    await queryClient.cancelQueries({ queryKey: ['staff'] });
    queryClient.removeQueries({ queryKey: ['staff'] });
    queryClient.setQueryData(ME, me);
    sessionClock.start(me.session, Date.now());
    markSignedIn();
    channel.postMessage('signed-in');
    // Rendered at once, before the caller drops the state of the sign-in pages.
    await navigate(returnTo, { replace: true, flushSync: true });
  };
}

export function forgetSession(): void {
  sessionClock.stop();
  sessionStorage.removeItem(SIGNED_IN_KEY);
  queryClient.removeQueries({ queryKey: ['staff'] });
  channel.postMessage('signed-out');
}
