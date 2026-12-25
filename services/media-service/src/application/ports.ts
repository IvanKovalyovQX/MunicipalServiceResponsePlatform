import type { MediaFailure, MediaKind } from '@msrp/contracts';
import type { FileLimits } from '@msrp/contracts/internal';
import type { Attachment, AttachWish, Media, Owner } from '../domain/media.ts';

/** A dependency does not answer. The work is repeated later and uses up no attempt. */
export class OutageError extends Error {
  constructor(
    readonly dependency: 'storage' | 'scanner' | 'converter' | 'catalog',
    cause?: unknown,
  ) {
    super(`${dependency} is not available`, { cause });
  }
}

/** The file itself is the reason. Repeating the work would change nothing. */
export class RefusedError extends Error {
  constructor(readonly reason: MediaFailure) {
    super(`Refused: ${reason}`);
  }
}

export interface UploadForm {
  readonly url: string;
  readonly fields: Record<string, string>;
}

export interface Storage {
  /** Creates the private buckets when they are missing. Does nothing after a success. */
  prepare(): Promise<void>;
  /** One key, one content type and exactly `size` bytes. Works while storage is down. */
  uploadForm(mediaId: string, size: number): Promise<UploadForm>;
  hasUpload(mediaId: string): Promise<boolean>;
  /** Reads the upload once. Stops as soon as it is longer than `limit`. */
  download(
    mediaId: string,
    path: string,
    limit: number,
    signal: AbortSignal,
  ): Promise<{ checksum: string; isTooLong: boolean }>;
  store(key: string, path: string, contentType: string): Promise<void>;
  deleteUpload(mediaId: string): Promise<void>;
  /** Deletes every result whose key starts with `prefix`. */
  deleteResults(prefix: string): Promise<void>;
  deleteResult(key: string): Promise<void>;
  uploadKeys(): AsyncIterable<string[]>;
  resultKeys(): AsyncIterable<string[]>;
  link(key: string, now: Date): Promise<string>;
}

export type Verdict = 'CLEAN' | 'UNSAFE' | 'LIMIT_EXCEEDED';
export interface Scanner {
  /** Throws `OutageError` unless the scanner gave a complete verdict on the whole file. */
  scan(path: string, signal: AbortSignal): Promise<Verdict>;
}

export interface ProcessorResult {
  readonly file: string;
  readonly preview: string;
  readonly contentType: string;
}
export interface MediaProcessor {
  /** Throws `RefusedError`, `OutageError`, or any other error, which uses up an attempt. */
  process(kind: MediaKind, folder: string, signal: AbortSignal): Promise<ProcessorResult>;
}

export interface CityLimits {
  /** Null for an unknown city. Throws `OutageError`. */
  of(cityId: string): Promise<FileLimits | null>;
}

export interface NewMedia {
  readonly id: string;
  readonly owner: Owner;
  readonly cityId: string;
  readonly kind: MediaKind;
  readonly size: number;
  readonly limitBytes: number;
}

export interface Job {
  readonly mediaId: string;
  readonly kind: MediaKind;
  readonly limitBytes: number;
  readonly attempt: number;
  readonly token: string;
  readonly correlationId: string;
}

export type Outcome =
  | {
      readonly status: 'READY';
      readonly checksum: string;
      readonly fileKey: string;
      readonly previewKey: string;
    }
  | { readonly status: 'FAILED'; readonly reason: MediaFailure };

/** The position of the first refused ID in the request. */
export interface AttachRefusal {
  readonly refusal: 'NOT_FOUND' | 'CONFLICT';
  readonly position: number;
}

export interface MediaStore {
  isReachable(): Promise<boolean>;
  /**
   * Null when added, otherwise the seconds until the account has a free place, or `ERASED` when
   * the account was deleted while the request was under way.
   */
  add(media: NewMedia, now: Date): Promise<number | 'ERASED' | null>;
  /** Only the caller's own file that was not removed. */
  findOwn(owner: Owner, id: string): Promise<Media | null>;
  /**
   * The caller's files that are not attached and not expired, newest first, one more than `limit`
   * when more follow. Null when `afterId` is not a file of the caller.
   */
  findUnattached(
    owner: Owner,
    page: { readonly afterId: string | null; readonly limit: number },
    now: Date,
  ): Promise<Media[] | null>;
  /** Null for a file that is not there any more. */
  complete(owner: Owner, id: string, now: Date): Promise<Media | null>;
  remove(owner: Owner, id: string, now: Date): Promise<'REMOVED' | 'ATTACHED' | 'NOT_FOUND'>;

  findMany(ids: readonly string[]): Promise<Media[]>;
  attach(ids: readonly string[], wish: AttachWish, now: Date): Promise<Media[] | AttachRefusal>;
  /** Returns the files that were removed because their account no longer exists. */
  release(ids: readonly string[], attachment: Attachment, now: Date): Promise<string[]>;

  /** The next waiting file. Accounts take turns. */
  claim(kind: MediaKind, now: Date): Promise<Job | null>;
  /** False when the job no longer belongs to this token. */
  renew(job: Job, now: Date): Promise<boolean>;
  /** Also true when an earlier call saved this outcome and its answer was lost. */
  finish(job: Job, outcome: Outcome, now: Date): Promise<boolean>;
  /** Waits until `next`. The attempt is given back unless the file may have caused the failure. */
  postpone(job: Job, next: Date, keepsAttempt: boolean): Promise<void>;
  /** Ends files whose attempts or time are used up. */
  failOverdue(now: Date): Promise<string[]>;

  /** Removes up to 100 expired unattached files. */
  expire(now: Date): Promise<string[]>;
  forgetOwners(now: Date): Promise<void>;
  /** Applies a deleted account once per event. Returns the removed files. */
  deleteOwner(eventId: string, residentId: string, now: Date): Promise<string[]>;
  /** What storage may still hold for these IDs. Unknown IDs are left out. */
  storageStates(ids: readonly string[]): Promise<Map<string, StorageState>>;
}

export interface StorageState {
  readonly needsUpload: boolean;
  /** Null while a job may be writing results. */
  readonly resultKeys: readonly string[] | null;
}
