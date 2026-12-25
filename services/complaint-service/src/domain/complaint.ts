import type { RejectionReason } from './settings.ts';

export type ComplaintStatus = 'OPEN' | 'IN_PROGRESS' | 'CLOSED' | 'REJECTED';
/** `TEXT_HIDDEN`: the moderator hid the text. Files follow their own setting. */
export type ModerationStatus = 'PENDING' | 'APPROVED' | 'TEXT_HIDDEN';

export interface LocalizedName {
  readonly uk: string;
  readonly en: string;
}

/** The object as it was at the time of submission. */
export interface ObjectSnapshot {
  readonly type: 'BUILDING' | 'STREET_SEGMENT' | 'AREA';
  readonly title: LocalizedName;
  readonly detail: LocalizedName | null;
  readonly districtName: LocalizedName;
}

export interface Complaint {
  readonly id: string;
  /** For the author and staff. It is never public. */
  readonly number: number;
  /** Null after the author deletes their account. */
  readonly authorId: string | null;
  readonly cityId: string;
  readonly cityTimezone: string;
  readonly districtId: string;
  readonly objectId: string;
  readonly objectSnapshot: ObjectSnapshot;
  readonly categoryId: string;
  /** As it was at the time of submission or of the last transfer. */
  readonly categoryName: LocalizedName;
  /** Null when no route is configured: the complaint is in the "Unrouted" queue. */
  readonly unitId: string | null;
  readonly assigneeId: string | null;
  /** The access of the assignee when they took the complaint (STF-06). */
  readonly assigneeRevision: number | null;
  readonly description: string;
  readonly status: ComplaintStatus;
  readonly moderationStatus: ModerationStatus;
  /** Counts the decisions of moderators. They never change `version`. */
  readonly moderationVersion: number;
  readonly isPriority: boolean;
  readonly slaStartedAt: Date;
  readonly dueAt: Date;
  readonly createdAt: Date;
  readonly closedAt: Date | null;
  /** Fixed at closing. Null for a closing that was made before the end was stored. */
  readonly reopenUntil: Date | null;
  /** Number of closures. Evidence is stored under the number of its closure. */
  readonly resolutionNo: number;
  readonly closingComment: string | null;
  readonly rejection: (RejectionReason & { readonly comment: string }) | null;
  readonly version: number;
}

export type StaffRole = 'EXECUTOR' | 'CONTROLLER' | 'PORTAL_ADMIN' | 'PLATFORM_ADMIN';

export interface StaffActor {
  readonly type: 'STAFF';
  readonly id: string;
  readonly role: StaffRole;
  /** Grows with every change of this person's access. */
  readonly revision: number;
}
export type Actor =
  { readonly type: 'RESIDENT'; readonly id: string } | StaffActor | { readonly type: 'SYSTEM' };

/** Who is named in the log. A resident never is: the log outlives the account (PRV-07). */
export type LogActor =
  | { readonly type: 'RESIDENT' }
  | { readonly type: 'STAFF'; readonly id: string }
  | { readonly type: 'SYSTEM' };

export const toLogActor = (actor: Actor): LogActor =>
  actor.type === 'STAFF' ? { type: 'STAFF', id: actor.id } : { type: actor.type };

export interface MediaFile {
  readonly id: string;
  /** Null after the owner deletes their account. */
  readonly ownerId: string | null;
  readonly type: 'PHOTO' | 'VIDEO';
  readonly status: 'UPLOADING' | 'PROCESSING' | 'READY' | 'FAILED';
}

export const isActive = ({ status }: Complaint) => status === 'OPEN' || status === 'IN_PROGRESS';

/** Active again after a closing. The number of closings never goes down. */
export const isReopened = (complaint: Complaint) =>
  isActive(complaint) && complaint.resolutionNo > 0;

/** A complaint is overdue from the exact moment of its deadline. */
export const isOverdue = (complaint: Complaint, now: Date) =>
  isActive(complaint) && now.getTime() >= complaint.dueAt.getTime();
