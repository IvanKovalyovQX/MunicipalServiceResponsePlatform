import type { BoundaryChanges, BoundaryDraft, BoundingBox, Outline } from '@msrp/contracts';
import { ApiError } from '@msrp/ui/http';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import type { AdminApi } from './api.ts';
import { inTime } from './in-time.ts';
import { ADMIN } from './session.ts';

/**
 * ADM-11: one request for each reading of the draft, never repeated by itself: counting is costly.
 * `round` tells readings of the same draft apart.
 */
export const changesQuery = (
  api: Pick<AdminApi, 'getBoundaryChanges'>,
  { cityId, version, base }: Pick<BoundaryDraft, 'cityId' | 'version' | 'base'>,
  round: number,
) =>
  queryOptions({
    queryKey: [ADMIN, 'boundary-changes', cityId, version, base, round],
    queryFn: ({ signal }) =>
      inTime(signal, (own) => api.getBoundaryChanges(cityId, { version, base }, own)),
    ...{ gcTime: 0, staleTime: Infinity, retry: false, networkMode: 'always' },
    ...{ refetchOnWindowFocus: false, refetchOnReconnect: false },
    // Equal numbers are new numbers too: a mark on the map goes away with the old ones.
    structuralSharing: false,
  });

/** What is known about the changes now. Old numbers are never kept beside something newer. */
export type Changes =
  | { readonly kind: 'waiting' | 'reading' | 'failed' }
  | { readonly kind: 'known'; readonly answer: BoundaryChanges };

export interface ChangesInput {
  readonly api: Pick<AdminApi, 'getBoundaryChanges'>;
  readonly data: BoundaryDraft;
  /** A save or a discard runs. */
  readonly saving: boolean;
  /** The draft is being read. */
  readonly reading: boolean;
  readonly reread: () => Promise<unknown>;
}

/** Nothing without a saved draft on the districts of now. */
export function useBoundaryChanges({ api, data, saving, reading, reread }: ChangesInput) {
  const isWanted = data.state === 'CURRENT';
  const isBusy = saving || reading;
  const [{ wasBusy, round }, setRound] = useState({ wasBusy: isBusy, round: 0 });
  if (wasBusy !== isBusy) setRound({ wasBusy: isBusy, round: isBusy ? round : round + 1 });
  const query = useQuery({ ...changesQuery(api, data, round), enabled: isWanted && !isBusy });
  const { error, isSuccess } = query;

  /** Once: the page may show a draft that is not the saved one any more. */
  const hasReread = useRef(false);
  useEffect(() => {
    if (isSuccess || saving) hasReread.current = false;
  }, [isSuccess, saving]);
  useEffect(() => {
    if (!(error instanceof ApiError) || error.status !== 409 || hasReread.current) return;
    hasReread.current = true;
    void reread();
    // Only a new failure is a reason.
  }, [error]);

  if (!isWanted) return undefined;
  const stateOf = (): Changes => {
    if (isBusy) return { kind: 'waiting' };
    if (query.isFetching) return { kind: 'reading' };
    if (error) return { kind: 'failed' };
    return query.data ? { kind: 'known', answer: query.data } : { kind: 'reading' };
  };
  return {
    now: stateOf(),
    again: () => {
      hasReread.current = false;
      void query.refetch();
    },
  };
}
export type ShownChanges = NonNullable<ReturnType<typeof useBoundaryChanges>>;

/** ADM-11: what is known to prevent publishing, and whether everything is known. */
export function obstaclesOf({ problems }: BoundaryDraft, answer: BoundaryChanges) {
  const isUnchecked = problems === undefined;
  const prevents = answer.outside.total > 0 || answer.emptiedDistrictIds.length > 0 || isUnchecked;
  return { isUnchecked, prevents, isReady: !prevents && answer.openComplaints !== undefined };
}

export const outlineOfBox = ([west, south, east, north]: BoundingBox): Outline => ({
  type: 'MultiPolygon',
  coordinates: [
    [
      [
        [west, south],
        [east, south],
        [east, north],
        [west, north],
        [west, south],
      ],
    ],
  ],
});
