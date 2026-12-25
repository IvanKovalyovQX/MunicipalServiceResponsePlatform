import type { SimilarComplaint, SimilarComplaintPage } from '@msrp/contracts';
import { withoutRepeats, type Paged } from '@msrp/ui/complaints';
import type { Loadable } from '@msrp/ui/app';
import type { PageOf } from '@msrp/ui/http';
import {
  useInfiniteQuery,
  useQueryClient,
  type InfiniteData,
  type QueryKey,
} from '@tanstack/react-query';

interface PagedOptions<T> {
  readonly queryKey: QueryKey;
  readonly read: (cursor: string | null, signal: AbortSignal) => Promise<PageOf<T>>;
  readonly enabled?: boolean;
}

/** A list with "Show more". Complaints change often, so an older answer is only a start. */
export function usePaged<T extends { readonly id: string }>(
  options: PagedOptions<T>,
): Loadable<Paged<T>> {
  const query = useInfiniteQuery({
    queryKey: options.queryKey,
    enabled: options.enabled ?? true,
    staleTime: 0,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) => options.read(pageParam, signal),
    getNextPageParam: ({ nextCursor }: PageOf<T>) => nextCursor,
  });
  const { data, error, hasNextPage, isFetchingNextPage, isFetchNextPageError } = query;
  if (data) {
    return {
      status: 'ready',
      data: {
        items: withoutRepeats(data.pages.flatMap(({ items }) => items)),
        hasMore: hasNextPage,
        isLoadingMore: isFetchingNextPage,
        moreFailed: isFetchNextPageError,
        onMore: () => void query.fetchNextPage(),
      },
    };
  }
  if (error) return { status: 'error', error, retry: () => void query.refetch() };
  return { status: 'loading' };
}

/** Shows at once in the list of similar complaints what the server has just saved. */
export function useMarkJoined(queryKey: QueryKey) {
  const queryClient = useQueryClient();
  return (id: string, subscribed: boolean) =>
    queryClient.setQueryData<InfiniteData<SimilarComplaintPage>>(queryKey, (data) => {
      if (!data) return data;
      const mark = (item: SimilarComplaint) => (item.id === id ? { ...item, subscribed } : item);
      const pages = data.pages.map((page) => ({ ...page, items: page.items.map(mark) }));
      return { ...data, pages };
    });
}

const RENEW_MS = 4 * 60_000;
/** For answers with links to files, which work for ten minutes. */
export const WITH_LINKS = {
  staleTime: RENEW_MS,
  refetchInterval: RENEW_MS,
  refetchOnMount: 'always',
} as const;

/** The keys of everything about complaints. Those of a resident contain who it is. */
export const keys = {
  history: (objectId: string) => ['complaints', 'history', objectId],
  own: (residentId: string, objectId: string | null) => ['complaints', 'own', residentId, objectId],
  ownPage: (residentId: string, id: string) => ['complaints', 'own-page', residentId, id],
  similar: (residentId: string, objectId: string, categoryId: string) => [
    ...['complaints', 'similar', residentId, objectId, categoryId],
  ],
  page: (id: string) => ['complaints', 'page', id],
  subscription: (residentId: string, id: string) => ['complaints', 'subscription', residentId, id],
  earlier: (residentId: string) => ['complaints', 'earlier', residentId],
};
