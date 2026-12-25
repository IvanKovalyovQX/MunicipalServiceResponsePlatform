import type { Attachment, AttachWish, Media } from './media.ts';

export const NOW = new Date('2026-12-25T12:00:00Z');
export const REPORT: Attachment = { complaintId: 'c1', purpose: 'REPORT', resolutionNo: null };
export const EVIDENCE: Attachment = { complaintId: 'c1', purpose: 'EVIDENCE', resolutionNo: 1 };
export const WISH: AttachWish = {
  owner: { type: 'RESIDENT', id: 'r1' },
  cityId: 'a',
  attachment: REPORT,
};
/** A ready, unattached photo of resident r1 for city a, with an hour left. */
export const mediaWith = (changes: Partial<Media> = {}): Media => ({
  ...{ id: 'm1', ownerType: 'RESIDENT', ownerId: 'r1', cityId: 'a', kind: 'PHOTO' },
  ...{ status: 'READY', reason: null, size: 1, fileKey: 'f', previewKey: 'p', attachment: null },
  expiresAt: new Date(NOW.getTime() + 3_600_000),
  ...changes,
});
