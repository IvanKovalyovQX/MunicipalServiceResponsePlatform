import type {
  AdminCity,
  BoundaryChanges,
  BoundaryDraft,
  CityBoundaryPublication,
  ConfirmBoundaryDraft,
  LocalizedText,
} from '@msrp/contracts';
import { ApiError } from '@msrp/ui/http';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { AdminApi } from './api.ts';
import { obstaclesOf, type Changes } from './boundary-changes.ts';
import { endedBy } from './boundary-follow.ts';
import { ADMIN } from './session.ts';

type Publication = NonNullable<CityBoundaryPublication['publication']>;
export const isRunning = (publication: Publication | undefined): boolean =>
  publication?.state === 'CONFIRMED' || publication?.state === 'PUBLISHING';

export interface PublishFacts {
  readonly data: BoundaryDraft;
  readonly now: Changes;
  readonly isUnsaved: boolean;
  /** A save, a discard, a confirmation, a reading or a publication is under way. */
  readonly isBusy: boolean;
  /** Nothing when it is not known. */
  readonly state: CityBoundaryPublication | undefined;
}
export type MayPublish =
  | { readonly kind: 'no' | 'yes' | 'silent' }
  | { readonly kind: 'otherJob'; readonly city: LocalizedText };

/** ADM-11: a draft is published only when everything that the admin decides on is on the page. */
export function mayPublish({ data, now, isUnsaved, isBusy, state }: PublishFacts): MayPublish {
  const isSeen =
    data.state === 'CURRENT' &&
    now.kind === 'known' &&
    now.answer.version === data.version &&
    now.answer.base === data.base &&
    obstaclesOf(data, now.answer).isReady;
  if (!isSeen || isUnsaved || isBusy || !state || isRunning(state.publication)) {
    return { kind: 'no' };
  }
  if (state.otherJob) return { kind: 'otherJob', city: state.otherJob.name };
  return { kind: state.processAnswers ? 'yes' : 'silent' };
}

/** What stands in the open dialog. It stays what was seen, whatever is read meanwhile. */
export interface Asked {
  readonly city: AdminCity;
  readonly draft: NonNullable<BoundaryDraft['draft']>;
  readonly moved: number;
  readonly openComplaints: number;
  readonly reportWaits: boolean;
  /** They wait to follow OpenStreetMap, which the publication ends. */
  readonly noLongerFollow: readonly LocalizedText[];
  readonly wanted: ConfirmBoundaryDraft;
}
export function askedOf(
  city: AdminCity,
  data: BoundaryDraft,
  { releaseId, moved, openComplaints }: BoundaryChanges,
  state: CityBoundaryPublication,
): Asked | undefined {
  const { version, base, draft, problems } = data;
  if (!draft || !problems || openComplaints === undefined) return undefined;
  return {
    ...{ city, draft, openComplaints, moved: moved.total, reportWaits: state.reportWaits },
    noLongerFollow: endedBy(data),
    wanted: { version, base, releaseId, newProblems: problems.newTotal },
  };
}

export type PublishResult = 'refused' | 'busy' | 'noAnswer' | { readonly failure: unknown };
/** Why a confirmation was not accepted, or that nobody knows whether it was. */
export function publishResultOf(failure: unknown): PublishResult {
  if (!(failure instanceof ApiError)) return 'noAnswer';
  if (failure.status === 409) return 'refused';
  if (failure.status === 503) return 'busy';
  return failure.status >= 500 ? 'noAnswer' : { failure };
}

/** Tells one reading from the next when the draft has to be read again. */
const stepOf = (publication: Publication | undefined) =>
  publication ? `${publication.id}/${isRunning(publication) ? 'runs' : publication.state}` : 'none';

export interface PublicationInput {
  readonly api: Pick<AdminApi, 'getBoundaryPublication'>;
  readonly cityId: string;
  readonly isWanted: boolean;
  /** How often the state is read while something keeps borders from being published. */
  readonly everyMs: number;
  readonly readDraft: () => Promise<unknown>;
}

/**
 * ADM-11: the last publication of the borders of a city. When one has ended, also that of another
 * admin, the draft is read again, and until then nothing can be done on the page.
 */
export function usePublication(input: PublicationInput) {
  const { api, cityId, isWanted, everyMs, readDraft } = input;
  const client = useQueryClient();
  const queryKey = [ADMIN, 'boundary-publication', cityId];
  const query = useQuery({
    ...{ queryKey, enabled: isWanted, gcTime: 0, staleTime: 0 },
    queryFn: ({ signal }) => api.getBoundaryPublication(cityId, signal),
    refetchInterval: ({ state }) => willChange(state.data) && everyMs,
  });
  const publication = query.data?.publication;
  const step = query.data && stepOf(publication);
  /** The one that the draft on the page belongs to. */
  const [read, setRead] = useState<string>();
  if (read === undefined && step !== undefined) setRead(step);
  const runs = isRunning(publication);
  const isBehind = read !== undefined && step !== undefined && step !== read;
  const hasEnded = isBehind && !runs;
  useEffect(() => {
    if (!hasEnded) return;
    // What a map update has found was compared with the map before.
    for (const name of ['map-update', 'map-effects']) {
      client.removeQueries({ queryKey: [ADMIN, name, cityId] });
    }
    void readDraft().finally(() => setRead(step));
    // Once for every one that has ended.
  }, [hasEnded, step]);
  return {
    /** Nothing after a failed first reading, and from a server that cannot publish yet. */
    state: query.data,
    failure: query.data || isOldServer(query.error) ? undefined : (query.error ?? undefined),
    isLocked: runs || isBehind,
    again: () => void query.refetch(),
    /** The answer of the server is newer than what is being read at this moment. */
    keep: async (next: CityBoundaryPublication) => {
      await client.cancelQueries({ queryKey });
      client.setQueryData(queryKey, next);
      // The page hears of it in a task of its own, and must be locked before the city is free.
      await new Promise((resolve) => setTimeout(resolve));
    },
  };
}
/** The page says what it waits for, so it has to notice the end of it. */
const willChange = (state: CityBoundaryPublication | undefined) =>
  state !== undefined &&
  (isRunning(state.publication) || state.otherJob !== undefined || !state.processAnswers);
const isOldServer = (error: unknown) => error instanceof ApiError && error.status === 404;
