import type { MediaFailure, MediaKind, MediaStatus } from '@msrp/contracts';
import type { AccountType, MediaPurpose } from '@msrp/contracts/internal';
import type { Media } from '../domain/media.ts';

export interface MediaRow {
  readonly id: string;
  readonly owner_type: AccountType;
  readonly owner_id: string | null;
  readonly city_id: string;
  readonly kind: MediaKind;
  readonly status: MediaStatus;
  readonly reason: MediaFailure | null;
  /** The driver gives `bigint` as text. */
  readonly size: string;
  readonly file_key: string | null;
  readonly preview_key: string | null;
  readonly complaint_id: string | null;
  readonly purpose: MediaPurpose | null;
  readonly resolution_no: number | null;
  readonly expires_at: Date | null;
}

export const MEDIA_COLUMNS = `id, owner_type, owner_id, city_id, kind, status, reason, size,
  file_key, preview_key, complaint_id, purpose, resolution_no, expires_at`;

export const toMedia = (row: MediaRow): Media => ({
  id: row.id,
  ownerType: row.owner_type,
  ownerId: row.owner_id,
  cityId: row.city_id,
  kind: row.kind,
  status: row.status,
  reason: row.reason,
  size: Number(row.size),
  fileKey: row.file_key,
  previewKey: row.preview_key,
  attachment:
    row.complaint_id && row.purpose
      ? { complaintId: row.complaint_id, purpose: row.purpose, resolutionNo: row.resolution_no }
      : null,
  expiresAt: row.expires_at,
});

/** Every change to a removed file. Its objects are deleted after the change is saved. */
export const REMOVED = `deleted_at = $1, original_key = NULL, file_key = NULL, preview_key = NULL,
  complaint_id = NULL, purpose = NULL, resolution_no = NULL,
  lease_token = NULL, lease_until = NULL, next_attempt_at = NULL`;
