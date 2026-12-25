import type {
  ComplaintFile as FileView,
  ComplaintHistoryItem,
  ComplaintRejection,
  MediaFailure,
  OwnComplaintFile,
  OwnComplaintItem,
} from '@msrp/contracts';
import type { MediaLinks } from '@msrp/contracts/internal';
import type { Complaint } from '../domain/complaint.ts';
import { failedFiles, isTextPublic, type ComplaintFile } from '../domain/visibility.ts';

/**
 * PRV-01, invariant 3: every public answer is built here from named fields. Never the number, the
 * author, the unit, the assignee, the deadline, the priority, the moderation state or a comment.
 */
export const toPublicFields = (complaint: Complaint): ComplaintHistoryItem => ({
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

export const toOwnFileView = (file: ComplaintFile, links: LinksById): OwnComplaintFile => ({
  ...toFileView(file, links),
  status: file.status,
  ...(file.reason !== null && { reason: file.reason as MediaFailure }),
});
