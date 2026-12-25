import type pg from 'pg';
import type {
  Complaint,
  ComplaintStatus,
  LocalizedName,
  ModerationStatus,
  ObjectSnapshot,
} from '../domain/complaint.ts';
import type { LogEntry } from '../domain/transitions.ts';
import type { ComplaintFile } from '../domain/visibility.ts';

/** The columns of a complaint with their values. */
export const toColumns = (complaint: Complaint) => ({
  id: complaint.id,
  number: complaint.number,
  author_id: complaint.authorId,
  city_id: complaint.cityId,
  city_timezone: complaint.cityTimezone,
  district_id: complaint.districtId,
  object_id: complaint.objectId,
  object_snapshot: complaint.objectSnapshot,
  category_id: complaint.categoryId,
  category_name: complaint.categoryName,
  unit_id: complaint.unitId,
  assignee_id: complaint.assigneeId,
  description: complaint.description,
  status: complaint.status,
  moderation_status: complaint.moderationStatus,
  is_priority: complaint.isPriority,
  sla_started_at: complaint.slaStartedAt,
  due_at: complaint.dueAt,
  created_at: complaint.createdAt,
  closed_at: complaint.closedAt,
  resolution_no: complaint.resolutionNo,
  closing_comment: complaint.closingComment,
  rejection_code: complaint.rejection?.code ?? null,
  rejection_name: complaint.rejection?.name ?? null,
  rejection_comment: complaint.rejection?.comment ?? null,
  version: complaint.version,
});

export interface ComplaintRow {
  readonly id: string;
  readonly number: number;
  readonly author_id: string | null;
  readonly city_id: string;
  readonly city_timezone: string;
  readonly district_id: string;
  readonly object_id: string;
  readonly object_snapshot: ObjectSnapshot;
  readonly category_id: string;
  readonly category_name: LocalizedName;
  readonly unit_id: string | null;
  readonly assignee_id: string | null;
  readonly description: string;
  readonly status: ComplaintStatus;
  readonly moderation_status: ModerationStatus;
  readonly is_priority: boolean;
  readonly sla_started_at: Date;
  readonly due_at: Date;
  readonly created_at: Date;
  readonly closed_at: Date | null;
  readonly resolution_no: number;
  readonly closing_comment: string | null;
  readonly rejection_code: string | null;
  readonly rejection_name: LocalizedName | null;
  readonly rejection_comment: string | null;
  readonly version: number;
}

export function toComplaint(row: ComplaintRow): Complaint {
  const { rejection_code: code, rejection_name: name, rejection_comment: comment } = row;
  return {
    id: row.id,
    number: row.number,
    authorId: row.author_id,
    cityId: row.city_id,
    cityTimezone: row.city_timezone,
    districtId: row.district_id,
    objectId: row.object_id,
    objectSnapshot: row.object_snapshot,
    categoryId: row.category_id,
    categoryName: row.category_name,
    unitId: row.unit_id,
    assigneeId: row.assignee_id,
    description: row.description,
    status: row.status,
    moderationStatus: row.moderation_status,
    isPriority: row.is_priority,
    slaStartedAt: row.sla_started_at,
    dueAt: row.due_at,
    createdAt: row.created_at,
    closedAt: row.closed_at,
    resolutionNo: row.resolution_no,
    closingComment: row.closing_comment,
    rejection: code !== null && name !== null && comment !== null ? { code, name, comment } : null,
    version: row.version,
  };
}

export async function insertComplaint(client: pg.PoolClient, complaint: Complaint): Promise<void> {
  const columns = Object.entries(toColumns(complaint));
  await client.query(
    `INSERT INTO complaint (${columns.map(([name]) => name).join(', ')})
     VALUES (${columns.map((_, index) => `$${index + 1}`).join(', ')})`,
    columns.map(([, value]) => value),
  );
}

export async function insertLog(client: pg.PoolClient, entry: LogEntry): Promise<void> {
  const { complaintId, actor, action, fromStatus, toStatus, payload, createdAt } = entry;
  await client.query(
    `INSERT INTO complaint_log
       (complaint_id, actor_type, actor_id, action, from_status, to_status, payload, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      ...[complaintId, actor.type, actor.type === 'STAFF' ? actor.id : null, action],
      ...[fromStatus, toStatus, payload, createdAt],
    ],
  );
}

export interface FileRow {
  readonly complaint_id: string;
  readonly media_id: string;
  readonly media_type: ComplaintFile['type'];
  readonly kind: ComplaintFile['kind'];
  readonly resolution_no: number | null;
  readonly status: ComplaintFile['status'];
  readonly reason: string | null;
  readonly is_hidden: boolean;
}

export const toFile = (row: FileRow): ComplaintFile => ({
  id: row.media_id,
  type: row.media_type,
  kind: row.kind,
  resolutionNo: row.resolution_no,
  status: row.status,
  reason: row.reason,
  isHidden: row.is_hidden,
});
