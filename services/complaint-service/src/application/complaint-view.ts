import type {
  ComplaintFile as FileView,
  ComplaintHistoryItem,
  ComplaintRejection,
  MediaFailure,
  EarlierEvidence,
  FollowedComplaint,
  OwnComplaintFile,
  OwnEarlierEvidence,
  OwnEvidenceFile,
  OwnComplaintItem,
} from '@msrp/contracts';
import type { MediaLinks } from '@msrp/contracts/internal';
import type { Complaint } from '../domain/complaint.ts';
import type { Closing } from '../domain/closings.ts';
import {
  failedFiles,
  isFileMarked,
  isTextPublic,
  type ComplaintFile,
  type NotShown,
  type Round,
} from '../domain/visibility.ts';

/**
 * PRV-01, invariant 3: every public answer is built here from named fields. Never the number, the
 * author, the unit, the assignee, the deadline, the priority, the moderation state or a comment.
 */
export const toPublicFields = (complaint: Complaint, hidden: NotShown): ComplaintHistoryItem => ({
  id: complaint.id,
  status: complaint.status,
  category: { id: complaint.categoryId, name: complaint.categoryName },
  createdAt: complaint.createdAt.toISOString(),
  ...(complaint.closedAt && { closedAt: complaint.closedAt.toISOString() }),
  timeZone: complaint.cityTimezone,
  cityId: complaint.cityId,
  districtId: complaint.districtId,
  objectId: complaint.objectId,
  object: complaint.objectSnapshot,
  ...(isTextPublic(complaint) && { description: complaint.description }),
  // Absent when no decision hides anything, so that it tells nothing about one (D-14).
  ...((hidden.content ?? hidden.evidence) && { notShown: hidden }),
});

/** For the author only. */
export const toOwnItem = (
  complaint: Complaint,
  files: readonly ComplaintFile[],
): OwnComplaintItem => ({
  id: complaint.id,
  number: complaint.number,
  status: complaint.status,
  category: { id: complaint.categoryId, name: complaint.categoryName },
  createdAt: complaint.createdAt.toISOString(),
  ...(complaint.closedAt && { closedAt: complaint.closedAt.toISOString() }),
  object: complaint.objectSnapshot,
  cityId: complaint.cityId,
  timeZone: complaint.cityTimezone,
  ...(complaint.rejection && { rejection: toRejection(complaint.rejection) }),
  failedFiles: failedFiles(files),
});

const toRejection = ({
  code,
  name,
  comment,
}: NonNullable<Complaint['rejection']>): ComplaintRejection => ({
  reason: { code, name },
  comment,
});

export type LinksById = ReadonlyMap<string, MediaLinks>;

export function toFileView(file: ComplaintFile, links: LinksById): FileView {
  const { preview, file: full } = links.get(file.id) ?? {};
  return { kind: file.type, ...(preview && { preview }), ...(full && { file: full }) };
}

export const toOwnFileView = (
  complaint: Complaint,
  file: ComplaintFile,
  links: LinksById,
): OwnComplaintFile => ({
  ...toOwnEvidenceView(complaint, file, links),
  status: file.status,
  ...(file.reason !== null && { reason: file.reason as MediaFailure }),
});

/** With the mark of what the public does not see (D-12). */
export const toOwnEvidenceView = (
  complaint: Complaint,
  file: ComplaintFile,
  links: LinksById,
): OwnEvidenceFile => ({
  ...toFileView(file, links),
  ...(isFileMarked(complaint, file) && { isHidden: true }),
});

export type ClosingsByNo = ReadonlyMap<number, Closing>;
/** A closing and its log entry are saved together. */
export function closingOf({ resolutionNo }: Round, closings: ClosingsByNo): Closing {
  const closing = closings.get(resolutionNo);
  if (!closing) throw new Error('A closing without its log entry');
  return closing;
}

/** For everybody: when it was, and never a comment or a reason. */
export const toEarlierView = (
  round: Round,
  closings: ClosingsByNo,
  links: LinksById,
): EarlierEvidence => ({
  closedAt: closingOf(round, closings).closedAt.toISOString(),
  files: round.files.map((file) => toFileView(file, links)),
});

export function toOwnEarlierView(
  complaint: Complaint,
  round: Round,
  closings: ClosingsByNo,
  links: LinksById,
): OwnEarlierEvidence {
  const { closedAt, comment, reopened } = closingOf(round, closings);
  return {
    closedAt: closedAt.toISOString(),
    ...(comment !== null && { closingComment: comment }),
    ...(reopened && { reopenedAt: reopened.at.toISOString(), reopenReason: reopened.reason }),
    files: round.files.map((file) => toOwnEvidenceView(complaint, file, links)),
  };
}

/** D-05: all that a subscriber learns of a rejected complaint. Never the comment or the object. */
export const toFollowedView = (
  { id, categoryId, categoryName, createdAt, cityTimezone, rejection }: Complaint,
  rejectedAt: Date,
): FollowedComplaint => {
  if (!rejection) throw new Error('A rejected complaint has a reason');
  return {
    id,
    status: 'REJECTED',
    category: { id: categoryId, name: categoryName },
    createdAt: createdAt.toISOString(),
    rejectedAt: rejectedAt.toISOString(),
    timeZone: cityTimezone,
    reason: { name: rejection.name },
  };
};
