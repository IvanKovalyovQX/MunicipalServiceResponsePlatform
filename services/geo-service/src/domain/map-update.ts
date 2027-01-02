/** One of these on the whole platform at a time. The first two prepare, the others publish. */
export const RUNNING_STATES = ['QUEUED', 'PREPARING', 'CONFIRMED', 'PUBLISHING'] as const;
export type RunningState = (typeof RUNNING_STATES)[number];

/** ADM-01: one update of the map of a city, started from the panel. */
export type StoredState = RunningState | 'READY' | 'PUBLISHED' | 'CANCELLED' | 'FAILED';
/** The last two are only ever found while reading, and never stored. */
export type UpdateState = StoredState | 'EXPIRED' | 'OUT_OF_DATE';

export const FAILURE_CODES = [
  ...(['SOURCE_UNAVAILABLE', 'SOURCE_INVALID', 'SOURCE_TOO_LARGE', 'NO_DISTRICTS'] as const),
  ...([
    'NO_OBJECTS',
    'DISTRICT_EMPTIED',
    'DISTRICT_NAME_TAKEN',
    'MAP_CHANGED',
    'PUBLISH_UNAVAILABLE',
  ] as const),
  ...(['TIMED_OUT', 'INTERRUPTED', 'INTERNAL'] as const),
] as const;
export type FailureCode = (typeof FAILURE_CODES)[number];

/** Counted from the start, and for a publication from its confirmation. Waiting is included. */
export const UPDATE_LIMIT_MS = 60 * 60_000;
/** A confirmed update that the import process does not take in this time is never taken. */
export const TAKE_LIMIT_MS = 5 * 60_000;
export const LEASE_MS = 60_000;
/** The import process is called silent after this time without a sign of life. */
export const SILENT_MS = 30_000;
export const REPORT_LIFE_MS = 7 * 24 * 60 * 60_000;

export interface UpdateTimes {
  readonly state: StoredState;
  readonly startedAt: Date;
  /** Set when the update became `READY`, or ended. */
  readonly finishedAt: Date | null;
  readonly confirmedAt: Date | null;
  readonly leaseUntil: Date | null;
  readonly failureCode: FailureCode | null;
  /** What the report was made from. */
  readonly releaseId: string | null;
  readonly dataVersion: number | null;
}

/** What is true about the map of the city now. */
export interface MapFacts {
  /** The staged rows of the city still belong to this update. */
  readonly isStaged: boolean;
  readonly newestReleaseId: string | null;
  readonly dataVersion: number;
}

export interface FoundState {
  readonly state: UpdateState;
  readonly failureCode: FailureCode | null;
}

const failed = (failureCode: FailureCode): FoundState => ({ state: 'FAILED', failureCode });

/** Why something that was confirmed does not run any more. Null while it waits or runs. */
export function publishingFailure(
  job: {
    readonly state: 'CONFIRMED' | 'PUBLISHING';
    readonly confirmedAt: Date | null;
    readonly leaseUntil: Date | null;
  },
  now: Date,
): 'TIMED_OUT' | 'INTERRUPTED' | null {
  const time = now.getTime();
  const since = job.confirmedAt?.getTime() ?? 0;
  if (time >= since + UPDATE_LIMIT_MS) return 'TIMED_OUT';
  const isForgotten =
    job.state === 'CONFIRMED'
      ? time >= since + TAKE_LIMIT_MS
      : !job.leaseUntil || time >= job.leaseUntil.getTime();
  return isForgotten ? 'INTERRUPTED' : null;
}

/**
 * The state as it is now. It is found from the time and the map at every read, so it is also true
 * when the import process has stopped.
 */
export function stateOf(update: UpdateTimes, facts: MapFacts, now: Date): FoundState {
  const { state, startedAt, finishedAt, confirmedAt, leaseUntil } = update;
  const time = now.getTime();
  const hasNoLease = !leaseUntil || time >= leaseUntil.getTime();
  if (state === 'QUEUED' || state === 'PREPARING') {
    if (time >= startedAt.getTime() + UPDATE_LIMIT_MS) return failed('TIMED_OUT');
    if (state === 'PREPARING' && hasNoLease) return failed('INTERRUPTED');
  }
  // The age of the report and the map no longer matter here. The job itself checks the map.
  if (state === 'CONFIRMED' || state === 'PUBLISHING') {
    const failure = publishingFailure({ state, confirmedAt, leaseUntil }, now);
    if (failure) return failed(failure);
  }
  if (state === 'READY') {
    if (!finishedAt || time >= finishedAt.getTime() + REPORT_LIFE_MS) {
      return { state: 'EXPIRED', failureCode: null };
    }
    const isCurrent =
      facts.isStaged &&
      facts.newestReleaseId === update.releaseId &&
      facts.dataVersion === update.dataVersion;
    if (!isCurrent) return { state: 'OUT_OF_DATE', failureCode: null };
  }
  return { state, failureCode: update.failureCode };
}

export const isRunning = (state: UpdateState): boolean =>
  RUNNING_STATES.some((running) => running === state);

/** What is being made from the source of the city, or waits to be published, must stay true. */
export const holdsSource = (state: UpdateState): boolean => isRunning(state) || state === 'READY';

/** What was confirmed is published or fails, but nobody stops it any more. */
export const canCancel = (state: UpdateState): boolean =>
  state === 'QUEUED' || state === 'PREPARING' || state === 'READY';

export const isAnswering = (seenAt: Date | null, now: Date): boolean =>
  seenAt !== null && now.getTime() - seenAt.getTime() < SILENT_MS;
