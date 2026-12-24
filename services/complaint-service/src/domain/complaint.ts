export type ComplaintStatus = 'OPEN' | 'IN_PROGRESS' | 'CLOSED' | 'REJECTED';

export interface Complaint {
  readonly id: string;
  /** Null after the author deletes their account. */
  readonly authorId: string | null;
  readonly cityId: string;
  readonly districtId: string;
  readonly objectId: string;
  readonly categoryId: string;
  /** Null when no route is configured: the complaint is in the "Unrouted" queue. */
  readonly unitId: string | null;
  readonly assigneeId: string | null;
  readonly description: string;
  readonly status: ComplaintStatus;
  readonly isPriority: boolean;
  readonly slaStartedAt: Date;
  readonly dueAt: Date;
  readonly createdAt: Date;
  readonly closedAt: Date | null;
  /** Number of closures. Evidence is stored under the number of its closure. */
  readonly resolutionNo: number;
  readonly version: number;
}

export type Actor =
  | { readonly type: 'RESIDENT'; readonly id: string }
  | { readonly type: 'STAFF'; readonly id: string }
  | { readonly type: 'SYSTEM' };

export interface MediaFile {
  readonly id: string;
  readonly ownerId: string;
  readonly type: 'PHOTO' | 'VIDEO';
  readonly status: 'UPLOADING' | 'PROCESSING' | 'READY' | 'FAILED';
}

export const isActive = ({ status }: Complaint) => status === 'OPEN' || status === 'IN_PROGRESS';

/** A complaint is overdue from the exact moment of its deadline. */
export const isOverdue = (complaint: Complaint, now: Date) =>
  isActive(complaint) && now.getTime() >= complaint.dueAt.getTime();
