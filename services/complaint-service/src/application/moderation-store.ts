import type { Complaint } from '../domain/complaint.ts';
import type { Decision } from '../domain/moderation.ts';
import type { LogEntry } from '../domain/transitions.ts';
import type { ComplaintFile } from '../domain/visibility.ts';
import type { ListPage } from './complaint-store.ts';

export interface WaitingComplaint {
  readonly complaint: Complaint;
  /** A file of the resident is still being processed. */
  readonly isProcessing: boolean;
}

/** What a request finds once it holds the staff member and the complaint. Both stay as they are. */
export interface ModeratedComplaint {
  readonly complaint: Complaint | null;
  readonly files: readonly ComplaintFile[];
  /** The newest access of this person that is known here. Null when nobody has told of any. */
  readonly knownRevision: number | null;
  /** The decision of this person that followed the version of the request, if any. */
  readonly saved: LogEntry | null;
}
export interface ModerationLock {
  readonly complaintId: string;
  readonly staffId: string;
  readonly moderationVersion: number;
  readonly leftMs: () => number;
}

export interface ModerationStore {
  /** Oldest first, without rejected ones. One more is returned when others follow. */
  waiting(cityId: string, page: ListPage): Promise<WaitingComplaint[]>;
  /** `save` writes the decision and its log entry. Nothing is saved when `work` throws. */
  underLock<T>(
    request: ModerationLock,
    work: (found: ModeratedComplaint, save: (decision: Decision) => Promise<void>) => Promise<T>,
  ): Promise<T>;
}
