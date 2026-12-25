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
  assignee_revision: complaint.assigneeRevision,
  description: complaint.description,
  status: complaint.status,
  moderation_status: complaint.moderationStatus,
  moderation_version: complaint.moderationVersion,
  is_priority: complaint.isPriority,
  sla_started_at: complaint.slaStartedAt,
  due_at: complaint.dueAt,
  created_at: complaint.createdAt,
  closed_at: complaint.closedAt,
  reopen_until: complaint.reopenUntil,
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
  readonly assignee_revision: number | null;
  readonly description: string;
  readonly status: ComplaintStatus;
  readonly moderation_status: ModerationStatus;
  readonly moderation_version: number;
  readonly is_priority: boolean;
  readonly sla_started_at: Date;
  readonly due_at: Date;
  readonly created_at: Date;
  readonly closed_at: Date | null;
  readonly reopen_until: Date | null;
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
    assigneeRevision: row.assignee_revision,
    description: row.description,
    status: row.status,
    moderationStatus: row.moderation_status,
    moderationVersion: row.moderation_version,
    isPriority: row.is_priority,
    slaStartedAt: row.sla_started_at,
    dueAt: row.due_at,
    createdAt: row.created_at,
    closedAt: row.closed_at,
    reopenUntil: row.reopen_until,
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

/**
 * Never the author: the account may have been deleted since the complaint was read. Never the
 * moderation: a decision has a statement of its own (MT-2).
 */
const CHANGEABLE = [
  ...['category_id', 'category_name', 'district_id', 'unit_id', 'assignee_id'],
  ...['assignee_revision', 'status', 'is_priority', 'sla_started_at', 'due_at', 'closed_at'],
  ...['resolution_no', 'closing_comment', 'rejection_code', 'rejection_name'],
  ...['rejection_comment', 'reopen_until', 'version'],
];

/** The caller holds the row. */
export async function updateComplaint(client: pg.PoolClient, complaint: Complaint): Promise<void> {
  const columns = Object.entries(toColumns(complaint)).filter(([name]) =>
    CHANGEABLE.includes(name),
  );
  const { rowCount } = await client.query(
    `UPDATE complaint SET ${columns.map(([name], index) => `${name} = $${index + 3}`).join(', ')}
     WHERE id = $1 AND version = $2 - 1`,
    [complaint.id, complaint.version, ...columns.map(([, value]) => value)],
  );
  if (rowCount !== 1) throw new Error('The complaint was changed without its lock');
}

export interface LogRow {
  readonly complaint_id: string;
  readonly actor_type: LogEntry['actor']['type'];
  readonly actor_id: string | null;
  readonly action: LogEntry['action'];
  readonly from_status: ComplaintStatus | null;
  readonly to_status: ComplaintStatus;
  readonly payload: LogEntry['payload'];
  readonly created_at: Date;
}

export const toLogEntry = (row: LogRow): LogEntry => ({
  complaintId: row.complaint_id,
  actor:
    row.actor_type === 'STAFF'
      ? { type: 'STAFF', id: row.actor_id ?? '' }
      : { type: row.actor_type },
  action: row.action,
  fromStatus: row.from_status,
  toStatus: row.to_status,
  payload: row.payload,
  createdAt: row.created_at,
});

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

export const FILE_COLUMNS =
  'complaint_id, media_id, media_type, kind, resolution_no, status, reason, is_hidden';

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
