import type pg from 'pg';
import type { StaffDetails, StaffListQuery, StaffReadStore } from '../application/staff-store.ts';
import type { Complaint } from '../domain/complaint.ts';
import type { StaffFilters } from '../domain/staff-cursor.ts';
import {
  toComplaint,
  toFile,
  toLogEntry,
  type ComplaintRow,
  type FileRow,
  type LogRow,
} from './complaint-rows.ts';
import { inTransaction } from './database.ts';

/** Written out, because only then does the planner see that an index covers the condition. */
const STATUS: Readonly<Record<StaffFilters['status'], string>> = {
  active: `status IN ('OPEN', 'IN_PROGRESS')`,
  OPEN: `status = 'OPEN'`,
  IN_PROGRESS: `status = 'IN_PROGRESS'`,
  CLOSED: `status = 'CLOSED'`,
  REJECTED: `status = 'REJECTED'`,
};

/** The conditions of a list with their values. The first ones are what the person may see. */
function conditionsOf({ staff, filters, createdFrom, createdBefore, after }: StaffListQuery) {
  const values: unknown[] = [];
  const value = (it: unknown) => `$${values.push(it)}`;
  const conditions = [STATUS[filters.status]];
  if (staff.role !== 'PLATFORM_ADMIN') {
    conditions.push(`city_id = ${value(staff.cityId)}`);
    if (staff.role === 'EXECUTOR')
      conditions.push(`unit_id = ANY (${value(staff.unitIds)}::uuid[])`);
  }
  for (const [column, wanted] of [
    ['city_id', filters.cityId],
    ['category_id', filters.categoryId],
    ['district_id', filters.districtId],
    ['unit_id', filters.unitId],
  ] as const) {
    if (wanted !== undefined) conditions.push(`${column} = ${value(wanted)}`);
  }
  if (filters.unrouted) conditions.push('unit_id IS NULL');
  if (filters.mine) conditions.push(`assignee_id = ${value(staff.id)}`);
  if (filters.priority !== undefined) {
    conditions.push(filters.priority ? 'is_priority' : 'NOT is_priority');
  }
  if (createdFrom) conditions.push(`created_at >= ${value(createdFrom)}`);
  if (createdBefore) conditions.push(`created_at < ${value(createdBefore)}`);
  if (after) {
    const place = [value(after.group === 1), value(after.at), value(after.id)] as const;
    conditions.push(
      `((NOT is_priority), created_at, id) >
         (${place[0]}::boolean, ${place[1]}::timestamptz, ${place[2]}::uuid)`,
    );
  }
  return { where: conditions.join(' AND '), values };
}

export class PostgresStaffReadStore implements StaffReadStore {
  constructor(private readonly pool: pg.Pool) {}

  async list(query: StaffListQuery): Promise<Complaint[]> {
    const { where, values } = conditionsOf(query);
    const { rows } = await this.pool.query<ComplaintRow>(
      `SELECT * FROM complaint WHERE ${where}
       ORDER BY (NOT is_priority), created_at, id LIMIT ${query.limit + 1}`,
      values,
    );
    return rows.map(toComplaint);
  }

  find(id: string): Promise<StaffDetails | null> {
    const read = async (client: pg.PoolClient) => {
      const complaint = await client.query<ComplaintRow>('SELECT * FROM complaint WHERE id = $1', [
        id,
      ]);
      if (!complaint.rows[0]) return null;
      const files = await client.query<FileRow>(
        `SELECT complaint_id, media_id, media_type, kind, resolution_no, status, reason, is_hidden
         FROM complaint_media WHERE complaint_id = $1 ORDER BY kind, resolution_no, position`,
        [id],
      );
      const log = await client.query<LogRow>(
        'SELECT * FROM complaint_log WHERE complaint_id = $1 ORDER BY id',
        [id],
      );
      const subscribers = await client.query<{ count: number }>(
        'SELECT count(*)::int AS count FROM complaint_subscriber WHERE complaint_id = $1',
        [id],
      );
      return {
        complaint: toComplaint(complaint.rows[0]),
        files: files.rows.map(toFile),
        log: log.rows.map(toLogEntry),
        subscriberCount: subscribers.rows[0]?.count ?? 0,
      };
    };
    // Otherwise the history could already hold an action that the complaint does not show yet.
    return inTransaction(this.pool, read, 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  }

  async timeZone(cityId: string): Promise<string | null> {
    const { rows } = await this.pool.query<{ timezone: string }>(
      'SELECT timezone FROM city WHERE id = $1',
      [cityId],
    );
    return rows[0]?.timezone ?? null;
  }
}
