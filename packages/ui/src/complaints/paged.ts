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
