import type { Clock } from '@msrp/service-kit';
import type pg from 'pg';
import { toChangeEvent } from '../application/change-event.ts';
import type {
  LockedComplaint,
  LockedWrites,
  LockRequest,
  SpentAttempt,
  StaffActionStore,
} from '../application/staff-store.ts';
import type { Complaint, LocalizedName } from '../domain/complaint.ts';
import type { StaffAccess } from '../domain/staff-access.ts';
import type { Change } from '../domain/transitions.ts';
import {
  insertLog,
  toComplaint,
  toLogEntry,
  updateComplaint,
  type ComplaintRow,
  type LogRow,
} from './complaint-rows.ts';
import { inTransaction } from './database.ts';
import { addEvent } from './outbox.ts';
import { once } from './processed-events.ts';
import { lockStaff } from './staff-lock.ts';

const RELEASE_BATCH = 100;

/** The complaint, its log entry and its event belong to one transaction (LIF-10, invariant 6). */
async function saveChange(client: pg.PoolClient, change: Change, correlationId: string) {
  await updateComplaint(client, change.complaint);
  await insertLog(client, change.log);
  await addEvent(client, toChangeEvent(change), correlationId, change.log.createdAt);
}

export class PostgresStaffActionStore implements StaffActionStore {
  constructor(
    private readonly pool: pg.Pool,
    private readonly clock: Clock,
  ) {}

  underLock<T>(
    { complaintId, staffId, version, leftMs }: LockRequest,
    work: (found: LockedComplaint, writes: LockedWrites) => Promise<T>,
  ): Promise<T> {
    return inTransaction(this.pool, async (client) => {
      const limit = String(Math.max(1, Math.round(leftMs())));
      await client.query(`SELECT set_config('transaction_timeout', $1, true)`, [limit]);
      await lockStaff(client, staffId);
      const { rows } = await client.query<ComplaintRow>(
        'SELECT * FROM complaint WHERE id = $1 FOR UPDATE',
        [complaintId],
      );
      const complaint = rows[0] ? toComplaint(rows[0]) : null;
      const found = await this.readLocked(client, complaint, staffId, version);
      return work(found, this.writes(client, complaintId, staffId));
    });
  }

  async forgetAttempt(id: string): Promise<void> {
    await this.pool.query('DELETE FROM closing_attempt WHERE id = $1', [id]);
  }

  async findSpentAttempts(seconds: number): Promise<SpentAttempt[]> {
    const { rows } = await this.pool.query<{
      id: string;
      complaint_id: string;
      resolution_no: number;
      releasable: string[];
      was_released: boolean;
    }>(
      `SELECT a.id, a.complaint_id, a.resolution_no, a.released_at IS NOT NULL AS was_released,
         ARRAY(SELECT m.id FROM unnest(a.media_ids) AS m (id)
               WHERE NOT EXISTS (SELECT 1 FROM complaint_media f
                                 WHERE f.complaint_id = a.complaint_id AND f.media_id = m.id)
              )::text[] AS releasable
       FROM closing_attempt a JOIN complaint c ON c.id = a.complaint_id
       WHERE (c.resolution_no >= a.resolution_no OR c.status = 'REJECTED')
         AND (a.released_at IS NULL OR a.released_at < now() - make_interval(secs => $1))
       ORDER BY a.created_at LIMIT ${RELEASE_BATCH}`,
      [seconds],
    );
    return rows.map((row) => ({
      ...{ id: row.id, complaintId: row.complaint_id, resolutionNo: row.resolution_no },
      ...{ releasable: row.releasable, wasReleased: row.was_released },
    }));
  }

  async markReleased(attemptId: string): Promise<void> {
    await this.pool.query(
      'UPDATE closing_attempt SET released_at = now() WHERE id = $1 AND released_at IS NULL',
      [attemptId],
    );
  }

  async applyAccess(
    event: { readonly id: string; readonly correlationId: string },
    access: StaffAccess,
    decide: (complaint: Complaint) => Change | null,
  ): Promise<number> {
    let changed = 0;
    await once(this.pool, this.clock, event.id, async (client) => {
      const { staffId, revision, active, role, cityId, unitIds } = access;
      await lockStaff(client, staffId);
      await client.query(
        `INSERT INTO staff_access (staff_id, revision, active, role, city_id, unit_ids)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (staff_id) DO UPDATE
           SET revision = excluded.revision, active = excluded.active, role = excluded.role,
             city_id = excluded.city_id, unit_ids = excluded.unit_ids
           WHERE staff_access.revision < excluded.revision`,
        [staffId, revision, active, role, cityId, unitIds],
      );
      const { rows } = await client.query<ComplaintRow>(
        `SELECT * FROM complaint
         WHERE assignee_id = $1 AND status = 'IN_PROGRESS' AND coalesce(assignee_revision, 0) < $2
         ORDER BY id FOR UPDATE`,
        [staffId, revision],
      );
      for (const row of rows) {
        const change = decide(toComplaint(row));
        if (!change) continue;
        await saveChange(client, change, event.correlationId);
        changed += 1;
      }
    });
    return changed;
  }

  private async readLocked(
    client: pg.PoolClient,
    complaint: Complaint | null,
    staffId: string,
    version: number,
  ): Promise<LockedComplaint> {
    const access = await client.query<{ revision: number }>(
      'SELECT revision FROM staff_access WHERE staff_id = $1',
      [staffId],
    );
    const id = complaint?.id ?? null;
    const saved = await client.query<LogRow>(
      `SELECT * FROM complaint_log
       WHERE complaint_id = $1 AND actor_id = $2 AND (payload->>'version')::int = $3 + 1`,
      [id, staffId, version],
    );
    const moved = await client.query<{ name: LocalizedName | null }>(
      `SELECT payload->'to'->'districtName' AS name FROM complaint_log
       WHERE complaint_id = $1 AND action = 'transfer' ORDER BY id DESC LIMIT 1`,
      [id],
    );
    const snapshot = complaint?.objectSnapshot.districtName ?? { uk: '', en: '' };
    return {
      complaint,
      knownRevision: access.rows[0]?.revision ?? null,
      saved: saved.rows[0] ? toLogEntry(saved.rows[0]) : null,
      districtName: moved.rows[0]?.name ?? snapshot,
    };
  }

  private writes(client: pg.PoolClient, complaintId: string, staffId: string): LockedWrites {
    return {
      recordAttempt: async ({ id, resolutionNo, mediaIds }) => {
        await client.query(
          `INSERT INTO closing_attempt
             (id, complaint_id, resolution_no, staff_id, media_ids, created_at)
           VALUES ($1, $2, $3, $4, $5, now())`,
          [id, complaintId, resolutionNo, staffId, mediaIds],
        );
      },
      save: (change, correlationId) => saveChange(client, change, correlationId),
      saveEvidence: async (attemptId, files) => {
        await client.query(
          `INSERT INTO complaint_media
             (complaint_id, media_id, position, media_type, kind, resolution_no, status)
           SELECT c.id, f.id, f.position, f.type, 'EVIDENCE', c.resolution_no, 'READY'
           FROM complaint c,
             unnest($2::uuid[], $3::text[]) WITH ORDINALITY AS f (id, type, position)
           WHERE c.id = $1`,
          [complaintId, files.map(({ id }) => id), files.map(({ type }) => type)],
        );
        await client.query('DELETE FROM closing_attempt WHERE id = $1', [attemptId]);
      },
    };
  }
}
