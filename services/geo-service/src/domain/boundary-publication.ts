import { changesRefusalOf, type WantedChanges } from './boundary-changes.ts';
import type { BoundaryFacts, DraftRefusal } from './boundary-draft.ts';
import { publishingFailure, type FailureCode } from './map-update.ts';

/** ADM-11: a confirmed draft of district borders. Nobody can stop it, and nothing is tried again. */
export type PublicationState = 'CONFIRMED' | 'PUBLISHING' | 'PUBLISHED' | 'FAILED';

/** Of the borders only. The others can end an update of the map too. */
export const BORDER_FAILURES = ['PREVENTED', 'NOT_CONFIRMED'] as const;
type BorderFailure = (typeof BORDER_FAILURES)[number];
export type PublicationFailure =
  | BorderFailure
  | Extract<
      FailureCode,
      'MAP_CHANGED' | 'PUBLISH_UNAVAILABLE' | 'TIMED_OUT' | 'INTERRUPTED' | 'INTERNAL'
    >;
/** What any job of the import process can end with. */
export type JobFailure = FailureCode | BorderFailure;

export interface PublicationTimes {
  readonly state: PublicationState;
  readonly confirmedAt: Date;
  readonly leaseUntil: Date | null;
  readonly failureCode: PublicationFailure | null;
}

/** As it is now: found at every read, so it is also true when the import process has stopped. */
export function publicationStateOf(
  { state, confirmedAt, leaseUntil, failureCode }: PublicationTimes,
  now: Date,
): { readonly state: PublicationState; readonly failureCode: PublicationFailure | null } {
  if (state === 'CONFIRMED' || state === 'PUBLISHING') {
    const failure = publishingFailure({ state, confirmedAt, leaseUntil }, now);
    if (failure) return { state: 'FAILED', failureCode: failure };
  }
  return { state, failureCode };
}

export const isPublishing = (state: PublicationState): boolean =>
  state === 'CONFIRMED' || state === 'PUBLISHING';

/** What the admin saw and agreed to. */
export interface WantedPublication extends WantedChanges {
  readonly releaseId: string;
  readonly newProblems: number;
}

/** Only exactly what was seen is published. Asked at the confirmation and again by the job. */
export function publicationRefusalOf(
  facts: BoundaryFacts,
  wanted: WantedPublication,
): DraftRefusal | { readonly kind: 'other-release' } | null {
  if (facts.releaseId !== null && facts.draft.length === 0) return { kind: 'no-draft' };
  return (
    changesRefusalOf(facts, wanted) ??
    (facts.releaseId === wanted.releaseId ? null : { kind: 'other-release' })
  );
}
