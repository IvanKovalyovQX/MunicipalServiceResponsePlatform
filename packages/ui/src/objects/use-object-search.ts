import type { ObjectSearchItem, ObjectSearchPage } from '@msrp/contracts';
import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../http.ts';

export type SearchObjects = (
  query: string,
  options: { readonly cursor: string | null; readonly signal: AbortSignal },
) => Promise<ObjectSearchPage>;

export type SearchState =
  | { readonly status: 'idle' | 'tooShort' | 'tooLong' }
  | {
      /** `loading` and `error` with items concern the next page. */
      readonly status: 'loading' | 'error' | 'ready';
      readonly query: string;
      readonly items: readonly ObjectSearchItem[];
      readonly nextCursor: string | null;
      /** Asked for with the button under the results: the next page, or another attempt. */
      readonly proceeding: boolean;
    };

/** One search at a time: a new one cancels the previous one, so its answer cannot appear later. */
export function useObjectSearch(search: SearchObjects, isTooShort: (query: string) => boolean) {
  const [state, setState] = useState<SearchState>({ status: 'idle' });
  const running = useRef<AbortController>(undefined);
  useEffect(() => () => running.current?.abort(), []);

  async function load(
    query: string,
    items: readonly ObjectSearchItem[],
    nextCursor: string | null,
    proceeding: boolean,
  ): Promise<void> {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    const { signal } = controller;
    const known = { query, items, nextCursor, proceeding };
    setState({ status: 'loading', ...known });
    try {
      const page = await search(query, { cursor: nextCursor, signal });
      if (signal.aborted) return;
      const all = [...items, ...page.items];
      setState({ ...known, status: 'ready', items: all, nextCursor: page.nextCursor });
    } catch (error) {
      if (signal.aborted) return;
      const refused = error instanceof ApiError && error.status === 400;
      setState(refused ? { status: 'tooLong' } : { status: 'error', ...known });
    }
  }

  return {
    state,
    start: (query: string) => {
      if (!isTooShort(query)) return void load(query, [], null, false);
      running.current?.abort();
      setState({ status: 'tooShort' });
    },
    /** The next page, or the same request again after a failure. */
    proceed: () => {
      if ('query' in state) void load(state.query, state.items, state.nextCursor, true);
    },
  };
}
