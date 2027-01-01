/** ADM-01: one update of the map of a city, started from the panel. */
export type StoredState = 'QUEUED' | 'PREPARING' | 'READY' | 'CANCELLED' | 'FAILED';
/** The last two are only ever found while reading, and never stored. */
export type UpdateState = StoredState | 'EXPIRED' | 'OUT_OF_DATE';

export const FAILURE_CODES = [
  ...(['SOURCE_UNAVAILABLE', 'SOURCE_INVALID', 'SOURCE_TOO_LARGE', 'NO_DISTRICTS'] as const),
  ...(['DISTRICT_EMPTIED', 'TIMED_OUT', 'INTERRUPTED', 'INTERNAL'] as const),
] as const;
export type FailureCode = (typeof FAILURE_CODES)[number];

/** Counted from the start, waiting included. */
export const UPDATE_LIMIT_MS = 60 * 60_000;
export const LEASE_MS = 60_000;
/** The import process is called silent after this time without a sign of life. */
export const SILENT_MS = 30_000;
export const REPORT_LIFE_MS = 7 * 24 * 60 * 60_000;

export interface UpdateTimes {
  readonly state: StoredState;
  readonly startedAt: Date;
  /** Set when the update became `READY`, or ended. */
  readonly finishedAt: Date | null;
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

/**
 * The state as it is now. It is found from the time and the map at every read, so it is also true
 * when the import process has stopped.
 */
export function stateOf(update: UpdateTimes, facts: MapFacts, now: Date): FoundState {
  const { state, startedAt, finishedAt, leaseUntil } = update;
  const time = now.getTime();
  if (state === 'QUEUED' || state === 'PREPARING') {
    if (time >= startedAt.getTime() + UPDATE_LIMIT_MS) return failed('TIMED_OUT');
    if (state === 'PREPARING' && (!leaseUntil || time >= leaseUntil.getTime())) {
      return failed('INTERRUPTED');
    }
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
  state === 'QUEUED' || state === 'PREPARING';

export const isAnswering = (seenAt: Date | null, now: Date): boolean =>
  seenAt !== null && now.getTime() - seenAt.getTime() < SILENT_MS;
