import type { MediaFacts } from '@msrp/contracts/internal';
import type { MediaFile } from '../domain/complaint.ts';
import type { LocalDay } from '../domain/local-day.ts';
import type { Change } from '../domain/transitions.ts';
import type { PublishedCity } from './ports.ts';

/** A recorded attempt to submit. Whoever knows the lease token works on it, nobody else. */
export interface Attempt {
  readonly id: string;
  readonly complaintId: string;
  readonly leaseToken: string;
  readonly mediaIds: readonly string[];
  /** An earlier request began it, and what that one sent may still arrive at media-service. */
  readonly isResumed: boolean;
}

export type Claim =
  | { readonly kind: 'NONE' }
  | { readonly kind: 'SAVED'; readonly id: string; readonly number: number }
  | { readonly kind: 'REUSED' }
  | { readonly kind: 'BUSY' }
  | { readonly kind: 'RESUMED'; readonly attempt: Attempt }
  /** Another content came with the key. The old attempt no longer has a key. */
  | { readonly kind: 'REPLACED'; readonly attempt: Attempt };

export interface NewAttempt {
  readonly citizenId: string;
  readonly key: string;
  readonly hash: string;
  readonly cityId: string;
  readonly media: readonly Pick<MediaFile, 'id' | 'type'>[];
}

export interface SaveRequest {
  readonly citizenId: string;
  readonly city: PublishedCity;
  readonly facts: readonly MediaFacts[];
  readonly correlationId: string;
  /** How much time is left. Asked when there is a connection, because waiting for one takes time. */
  readonly leftMs: () => number;
}
/** What the domain needs from inside the transaction, under the lock of the resident. */
export interface SaveReads {
  countSubmitted(day: LocalDay): Promise<number>;
  nextNumber(): Promise<number>;
}

export interface SubmissionStore {
  claim(citizenId: string, key: string, hash: string): Promise<Claim>;
  countSubmitted(citizenId: string, cityId: string, day: LocalDay): Promise<number>;
  /** `TAKEN`: another request has recorded the key. `ERASED`: the account was deleted. */
  begin(attempt: NewAttempt): Promise<Attempt | 'TAKEN' | 'ERASED'>;
  /**
   * Complaint, log entry, event, file states and the end of the attempt in one transaction.
   * `LOST`: somebody else has the attempt now.
   */
  save(
    attempt: Attempt,
    request: SaveRequest,
    build: (reads: SaveReads) => Promise<Change>,
  ): Promise<Change | 'LOST' | 'ERASED'>;
  /**
   * Takes the key away and keeps the lease. It comes before every release: a release that nobody
   * waits for any more may still arrive, and must not meet a complaint that a repeat has saved.
   * False when somebody else has the attempt, or it is saved: its files are then not ours.
   */
  giveUp(attempt: Attempt): Promise<boolean>;
  /**
   * Ends the lease and keeps the attempt, for a repeat or for recovery. `keepsAge`: this was no
   * activity of the resident, so recovery comes back without waiting again.
   */
  free(attempt: Attempt, options?: { readonly keepsAge: boolean }): Promise<void>;
  /** The files are released. Recovery releases the files once more and then deletes the attempt. */
  retire(attempt: Attempt): Promise<void>;
  /** Deletes the attempt with its files' rows. Does nothing to one that has been saved. */
  remove(attempt: Attempt): Promise<void>;

  /** IDs of unfinished attempts that nobody has touched for so long, oldest first. */
  findAbandoned(seconds: number): Promise<string[]>;
  /** Takes the key away, as `giveUp` does. Null when it is no longer abandoned. */
  claimAbandoned(
    id: string,
    seconds: number,
  ): Promise<{ readonly attempt: Attempt; readonly isReleased: boolean } | null>;
  forgetErased(): Promise<void>;
}
