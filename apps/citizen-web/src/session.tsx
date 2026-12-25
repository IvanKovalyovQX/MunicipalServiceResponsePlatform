import type { Locale, Me } from '@msrp/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { ApiClient, ApiError } from './api.ts';

export const api = new ApiClient();

const ME = ['me'];

/** The address of a registration that waits for confirmation. Signing in or out clears it. */
export const registered: { email?: string } = {};

/** Language changes are saved one after another, so the last choice wins. */
let savingLocale: Promise<unknown> = Promise.resolve();

/** Null means a guest. A failed or slow request leaves `data` undefined and blocks nothing. */
export const useMe = (refetchOnMount: boolean | 'always' = true) =>
  useQuery({
    queryKey: ME,
    queryFn: ({ signal }) => api.getMe(signal),
    staleTime: 0,
    refetchOnMount,
  });

/** Records the result of signing in or out, so that an older answer cannot replace it. */
export function useSetMe() {
  const queryClient = useQueryClient();
  return useCallback(
    async (me: Me | null) => {
      await queryClient.cancelQueries({ queryKey: ME });
      registered.email = undefined;
      queryClient.setQueryData(ME, me);
    },
    [queryClient],
  );
}

/**
 * For answers that say that nobody is signed in any more. One that was asked for before the
 * resident signed in again says nothing about now.
 */
export function useSessionWatch() {
  const queryClient = useQueryClient();
  const setMe = useSetMe();
  return useMemo(() => {
    const changes = () => queryClient.getQueryState(ME)?.dataUpdateCount;
    return async <T,>(ask: () => Promise<T>): Promise<T> => {
      const before = changes();
      try {
        return await ask();
      } catch (error) {
        const hasEnded = error instanceof ApiError && error.code === 'UNAUTHENTICATED';
        if (hasEnded && changes() === before) await setMe(null);
        throw error;
      }
    };
  }, [queryClient, setMe]);
}

export interface Session {
  readonly me: Me | null;
  /** It is not known yet whether somebody is signed in. */
  readonly isLoading: boolean;
  readonly saveLocale: (locale: Locale) => void;
}

/** The default is a guest, so the pages also work without a session. */
const SessionContext = createContext<Session>({
  me: null,
  isLoading: false,
  saveLocale: () => undefined,
});

export const useSession = () => useContext(SessionContext);
export const SessionContextProvider = SessionContext.Provider;

export function SessionProvider({ children }: { children: ReactNode }) {
  const { data, isPending } = useMe();
  const me = data ?? null;
  const queryClient = useQueryClient();
  const id = me?.id;
  const session = useMemo<Session>(
    () => ({
      me,
      isLoading: isPending,
      saveLocale: (locale) => {
        // The page has already changed its language. The account only affects later emails.
        if (!id) return;
        const now = () => queryClient.getQueryData<Me | null>(ME)?.id;
        savingLocale = savingLocale
          .then(async () => {
            // Somebody may sign out or in meanwhile: before the request or before its answer.
            if (now() !== id) return;
            const saved = await api.saveLocale(locale);
            if (now() === id) queryClient.setQueryData(ME, saved);
          })
          .catch(() => undefined);
      },
    }),
    [me, isPending, id, queryClient],
  );
  return <SessionContext value={session}>{children}</SessionContext>;
}
