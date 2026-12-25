import type { Loadable } from '../app/loadable.tsx';

/** A list that is read page by page. */
export interface Paged<T> {
  readonly items: readonly T[];
  readonly hasMore: boolean;
  readonly isLoadingMore: boolean;
  /** The next page did not come. The button asks for it again. */
  readonly moreFailed: boolean;
  readonly onMore: () => void;
}

/** An entry may have moved to another page meanwhile. It is shown once (spec 4.8). */
export function withoutRepeats<T extends { readonly id: string }>(items: readonly T[]): T[] {
  return [...new Map(items.map((item) => [item.id, item])).values()];
}

/** The part of an infinite query that a list needs. */
interface PagedQuery<T> {
  readonly data: { readonly pages: readonly { readonly items: readonly T[] }[] } | undefined;
  readonly error: unknown;
  readonly refetch: () => unknown;
  readonly fetchNextPage: () => unknown;
  readonly hasNextPage: boolean;
  readonly isFetchingNextPage: boolean;
  readonly isFetchNextPageError: boolean;
}

/** Pages that are already here stay on the screen when reading more of them fails. */
export function toPaged<T extends { readonly id: string }>(
  query: PagedQuery<T>,
): Loadable<Paged<T>> {
  const { data, error } = query;
  if (data) {
    return {
      status: 'ready',
      data: {
        items: withoutRepeats(data.pages.flatMap(({ items }) => items)),
        hasMore: query.hasNextPage,
        isLoadingMore: query.isFetchingNextPage,
        moreFailed: query.isFetchNextPageError,
        onMore: () => void query.fetchNextPage(),
      },
    };
  }
  if (error) return { status: 'error', error, retry: () => void query.refetch() };
  return { status: 'loading' };
}
