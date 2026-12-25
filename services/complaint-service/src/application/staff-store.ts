import type { Complaint } from '../domain/complaint.ts';
import type { Position } from '../domain/history-cursor.ts';
import type { LocalDay } from '../domain/local-day.ts';
import type { StaffAccess, StaffMember } from '../domain/staff-access.ts';
import type { StaffFilters } from '../domain/staff-cursor.ts';
import type { Change, LogEntry } from '../domain/transitions.ts';
import type { ComplaintFile } from '../domain/visibility.ts';

export interface StaffListQuery {
  readonly staff: StaffMember;
  readonly filters: StaffFilters;
  /** Of `from` and `to`. */
  readonly createdFrom: LocalDay['start'] | null;
  readonly createdBefore: LocalDay['end'] | null;
  readonly after: Position | null;
  /** One more is returned when others follow. */
  readonly limit: number;
}
export interface StaffDetails {
  readonly complaint: Complaint;
  readonly files: readonly ComplaintFile[];
  /** Oldest first. */
  readonly log: readonly LogEntry[];
  readonly subscriberCount: number;
}

export interface StaffReadStore {
  /** Only what this person may see. */
  list(query: StaffListQuery): Promise<Complaint[]>;
  /** Everything as it was at one moment. */
  find(id: string): Promise<StaffDetails | null>;
  /** Null for a city without complaints that this service has never heard of. */
  timeZone(cityId: string): Promise<string | null>;
}

/** What a request finds once it holds the staff member and the complaint. Both stay as they are. */
export interface LockedComplaint {
  readonly complaint: Complaint | null;
  /** The newest access of this person that is known here. Null when nobody has told of any. */
  readonly knownRevision: number | null;
  /** What this person has done to the complaint with this version, if anything. */
  readonly saved: LogEntry | null;
  /** The name of the present district. */
  readonly districtName: Complaint['objectSnapshot']['districtName'];
}
export interface LockRequest {
  readonly complaintId: string;
  readonly staffId: string;
  readonly version: number;
  /** How much time is left. Asked when there is a connection, because waiting for one takes time. */
  readonly leftMs: () => number;
}

export interface NewClosingAttempt {
  readonly id: string;
  readonly resolutionNo: number;
  readonly mediaIds: readonly string[];
}
export interface EvidenceFile {
  readonly id: string;
  readonly type: ComplaintFile['type'];
}

/** What can be written while the lock is held. */
export interface LockedWrites {
  recordAttempt(attempt: NewClosingAttempt): Promise<void>;
  /** The complaint, the log entry and the event of a change (invariant 6). */
  save(change: Change, correlationId: string): Promise<void>;
  /** All files of the attempt prove the closing now, so it leaves nothing to release. */
  saveEvidence(attemptId: string, files: readonly EvidenceFile[]): Promise<void>;
}

export interface SpentAttempt {
  readonly id: string;
  readonly complaintId: string;
  readonly resolutionNo: number;
  /** Without the files that prove a closing of this complaint. */
  readonly releasable: readonly string[];
  readonly wasReleased: boolean;
}

export interface StaffActionStore {
  /**
   * Holds the staff member and then the complaint while `work` decides and writes, all in one
   * transaction. Nothing of it is saved when `work` throws.
   */
  underLock<T>(
    request: LockRequest,
    work: (found: LockedComplaint, writes: LockedWrites) => Promise<T>,
  ): Promise<T>;
  /** Nothing was attached for it. */
  forgetAttempt(id: string): Promise<void>;

  /**
   * Attempts whose number no closing can use any more: not released yet, or released at least
   * `seconds` ago.
   */
  findSpentAttempts(seconds: number): Promise<SpentAttempt[]>;
  markReleased(attemptId: string): Promise<void>;

  /**
   * Once for each event: keeps the access if it is the newest, and saves what `decide` makes of
   * each complaint that the person took with an older access and still has.
   */
  applyAccess(
    event: { readonly id: string; readonly correlationId: string },
    access: StaffAccess,
    decide: (complaint: Complaint) => Change | null,
  ): Promise<number>;
}
