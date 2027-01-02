import type { Locale, StaffMe } from '@msrp/contracts';
import type { Credentials } from '@msrp/ui/app';
import { ApiError } from '@msrp/ui/http';
import { QueryClient, useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { AdminApi, usesSession } from './api.ts';
import { BoundaryWorks } from './boundary-work.ts';
import { toPanelPath } from './paths.ts';
import { phaseAt, SessionClock } from './session-clock.ts';

const ME = ['staff', 'me'];
/** Everything else that only an admin may see begins with this. */
export const ADMIN = 'admin';
const SIGNED_IN_KEY = 'msrp.admin-signed-in';
export const SESSION_CHANNEL = 'msrp.admin-session';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failures, error) =>
        failures < 2 && !(error instanceof ApiError && error.status < 500),
      refetchOnWindowFocus: false,
    },
  },
});

export const sessionClock = new SessionClock();
/** Unlike the query cache it outlives the session, for the person who signs in again. */
export const boundaryWorks = new BoundaryWorks();

/** An ended session is recorded as `null`; the open page then sends the person to sign in. */
const recordEnd = () => queryClient.setQueryData(ME, null);

export const api = new AdminApi('', recordEnd, (method, path) => {
  if (!usesSession(method, path)) return;
  const activeAt = Date.now();
  sessionClock.active(activeAt);
  channel.postMessage({ activeAt });
});

async function loadMe(signal?: AbortSignal): Promise<StaffMe> {
  const claimed = boundaryWorks.askOwner();
  const me = await api.getMe(signal);
  // Otherwise it may be about the person before, and a newer answer is on its way.
  if (claimed(me.id)) sessionClock.start(me.session, Date.now());
  return me;
}

/** Any request extends the session. */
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
    // Another tab or the staff portal may have signed out.
    refetchOnWindowFocus: 'always',
  });

/** All tabs share one cookie, so signing in or out in one tab changes the person in every tab. */
type TabMessage = 'signed-in' | 'signed-out' | { readonly activeAt: number };
const channel = new BroadcastChannel(SESSION_CHANNEL);
channel.onmessage = ({ data }: MessageEvent<TabMessage>) => {
  if (typeof data === 'object') {
    sessionClock.active(data.activeAt);
    return;
  }
  sessionClock.stop();
  queryClient.removeQueries({ queryKey: [ADMIN] });
  if (data === 'signed-in') {
    boundaryWorks.doubtOwner();
    void queryClient.resetQueries({ queryKey: ME });
    return;
  }
  boundaryWorks.clear();
  sessionStorage.removeItem(SIGNED_IN_KEY);
  recordEnd();
};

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

export type SignInNotice = 'expired' | 'step-expired';
const NOTICES: readonly SignInNotice[] = ['expired', 'step-expired'];

export const toNotice = (value: string | null) => NOTICES.find((notice) => notice === value);

/** Adds the page to return to, and the reason for asking to sign in. */
export function stepPath(step: string, returnTo: string, notice?: SignInNotice): string {
  const query = new URLSearchParams();
  if (returnTo !== '/') query.set('returnTo', returnTo);
  if (notice) query.set('notice', notice);
  return query.size > 0 ? `${step}?${query}` : step;
}

export const returnPathOf = (search: string) =>
  toPanelPath(new URLSearchParams(search).get('returnTo'));

/** The page after the password. Without a second factor it only leads to the staff portal. */
export async function enterPassword({ email, password }: Credentials, returnTo: string) {
  const { next } = await api.signIn(email, password);
  return next === 'SETUP' ? '/setup-needed' : stepPath('/2fa', returnTo);
}

/** Called when a protected page opens, also in a tab where nobody typed a password. */
export const markSignedIn = () => sessionStorage.setItem(SIGNED_IN_KEY, '1');

/** True if this tab was signed in and nobody signed out: then the session has expired. */
export const wasSignedIn = () => sessionStorage.getItem(SIGNED_IN_KEY) !== null;

/** Opens the panel after the second factor. */
export function useEnterPanel(returnTo: string) {
  const navigate = useNavigate();
  return async (me: StaffMe) => {
    // First: an answer to the person before may come at any wait.
    boundaryWorks.claim(me.id);
    await queryClient.cancelQueries({ queryKey: ME });
    queryClient.removeQueries({ queryKey: [ADMIN] });
    queryClient.setQueryData(ME, me);
    sessionClock.start(me.session, Date.now());
    markSignedIn();
    channel.postMessage('signed-in');
    await navigate(returnTo, { replace: true });
  };
}

/** After signing out nothing of the person stays, in this tab or in another one. */
export function useSignOut() {
  const navigate = useNavigate();
  return async () => {
    await api.signOut().catch((error: unknown) => {
      if (!(error instanceof ApiError && error.code === 'UNAUTHENTICATED')) throw error;
    });
    boundaryWorks.clear();
    // First, so that the open page does not take it for the end of the session.
    sessionStorage.removeItem(SIGNED_IN_KEY);
    await navigate('/sign-in', { flushSync: true });
    sessionClock.stop();
    queryClient.removeQueries({ queryKey: ['staff'] });
    queryClient.removeQueries({ queryKey: [ADMIN] });
    channel.postMessage('signed-out');
  };
}
