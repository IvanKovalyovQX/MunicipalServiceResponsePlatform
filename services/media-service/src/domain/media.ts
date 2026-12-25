import type { MediaFailure, MediaKind, MediaStatus } from '@msrp/contracts';
import type { AccountType, MediaPurpose } from '@msrp/contracts/internal';

export interface Owner {
  readonly type: AccountType;
  readonly id: string;
}

export interface Attachment {
  readonly complaintId: string;
  readonly purpose: MediaPurpose;
  /** Only for evidence. */
  readonly resolutionNo: number | null;
}

export interface Media {
  readonly id: string;
  readonly ownerType: AccountType;
  /** Null when the account was deleted. */
  readonly ownerId: string | null;
  readonly cityId: string;
  readonly kind: MediaKind;
  readonly status: MediaStatus;
  readonly reason: MediaFailure | null;
  readonly size: number;
  readonly fileKey: string | null;
  readonly previewKey: string | null;
  readonly attachment: Attachment | null;
  /** Null for an attached file: those are never cleaned up. */
  readonly expiresAt: Date | null;
}

const MINUTE = 60_000;
export const UPLOAD_MS = 15 * MINUTE;
export const LINK_SECONDS = 600;
/** For an unattached file, and for the longest possible processing. */
export const DAY_MS = 24 * 60 * MINUTE;
export const MAX_ATTEMPTS = 3;
export const PLACES = 30;

export const after = (time: Date, ms: number) => new Date(time.getTime() + ms);

const sameAttachment = (one: Attachment, other: Attachment) =>
  one.complaintId === other.complaintId &&
  one.purpose === other.purpose &&
  one.resolutionNo === other.resolutionNo;

export interface AttachWish {
  readonly owner: Owner;
  readonly cityId: string;
  readonly attachment: Attachment;
}
export type AttachDecision = 'ATTACH' | 'ALREADY' | 'NOT_FOUND' | 'CONFLICT';

/** DF-07, DF-11: a file is attached once. The same wish repeated changes nothing, at any time. */
export function decideAttach(
  media: Media | undefined,
  wish: AttachWish,
  now: Date,
): AttachDecision {
  if (!media || media.ownerType !== wish.owner.type) return 'NOT_FOUND';
  const isOwn = media.ownerId === wish.owner.id;
  if (media.attachment && sameAttachment(media.attachment, wish.attachment)) {
    // Without an owner the account was deleted after the file had been attached.
    if (!isOwn && media.ownerId !== null) return 'NOT_FOUND';
    return media.cityId === wish.cityId ? 'ALREADY' : 'CONFLICT';
  }
  if (!isOwn) return 'NOT_FOUND';
  if (media.attachment) return 'CONFLICT';
  if (media.expiresAt && media.expiresAt <= now) return 'NOT_FOUND';
  if (media.cityId !== wish.cityId) return 'CONFLICT';
  return media.status === 'PROCESSING' || media.status === 'READY' ? 'ATTACH' : 'CONFLICT';
}

export type ReleaseDecision = 'RELEASE' | 'REMOVE' | 'LEAVE';

/** DF-19: only a file that is attached exactly so. Nobody is left to use a deleted account's. */
export function decideRelease(media: Media, attachment: Attachment): ReleaseDecision {
  if (!media.attachment || !sameAttachment(media.attachment, attachment)) return 'LEAVE';
  return media.ownerId === null ? 'REMOVE' : 'RELEASE';
}

/** Evidence comes from staff, with the number of the closure; a report comes from a resident. */
export const fitsPurpose = (type: AccountType, { purpose, resolutionNo }: Attachment) =>
  type === 'STAFF'
    ? purpose === 'EVIDENCE' && resolutionNo !== null
    : purpose === 'REPORT' && resolutionNo === null;

/**
 * DF-04: null when one more upload is allowed, otherwise the seconds until it is. Each time is
 * the moment at which one used place becomes free; an overdue cleanup makes it a past one.
 */
export function secondsUntilPlace(freeAt: readonly Date[], now: Date): number | null {
  if (freeAt.length < PLACES) return null;
  const times = freeAt.map((time) => time.getTime()).sort((a, b) => a - b);
  const next = times[times.length - PLACES] ?? now.getTime();
  return Math.max(1, Math.ceil((next - now.getTime()) / 1000));
}
