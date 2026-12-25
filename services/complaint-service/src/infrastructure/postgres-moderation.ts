import type pg from 'pg';
import type { ListPage } from '../application/complaint-store.ts';
import type {
  ModeratedComplaint,
  ModerationLock,
  ModerationStore,
  WaitingComplaint,
} from '../application/moderation-store.ts';
import type { Decision } from '../domain/moderation.ts';
import {
  FILE_COLUMNS,
  insertLog,
  toComplaint,
  toFile,
  toLogEntry,
  type ComplaintRow,
  type FileRow,
  type LogRow,
} from './complaint-rows.ts';
import { inTransaction } from './database.ts';
import { holdForStaff } from './locked-complaint.ts';

export class PostgresModerationStore implements ModerationStore {
  constructor(private readonly pool: pg.Pool) {}

  async waiting(cityId: string, { after, limit }: ListPage): Promise<WaitingComplaint[]> {
    const { rows } = await this.pool.query<ComplaintRow & { is_processing: boolean }>(
      `SELECT c.*, EXISTS (
           SELECT 1 FROM complaint_media m
           WHERE m.complaint_id = c.id AND m.kind = 'REPORT' AND m.status = 'PROCESSING'
         ) AS is_processing
       FROM complaint c
       WHERE c.city_id = $1 AND c.moderation_status = 'PENDING' AND c.status <> 'REJECTED'
         ${after ? 'AND (c.created_at, c.id) > ($2::timestamptz, $3::uuid)' : ''}
       ORDER BY c.created_at, c.id LIMIT ${limit + 1}`,
      after ? [cityId, after.at, after.id] : [cityId],
    );
    return rows.map((row) => ({ complaint: toComplaint(row), isProcessing: row.is_processing }));
  }

  underLock<T>(
    lock: ModerationLock,
    work: (found: ModeratedComplaint, save: (decision: Decision) => Promise<void>) => Promise<T>,
  ): Promise<T> {
    return inTransaction(this.pool, async (client) => {
      const { complaint, knownRevision } = await holdForStaff(client, lock);
      const { complaintId, staffId, moderationVersion } = lock;
      // After the lock: a file whose state changes holds the complaint as well.
      const files = await client.query<FileRow>(
        `SELECT ${FILE_COLUMNS} FROM complaint_media WHERE complaint_id = $1`,
        [complaintId],
      );
      const saved = await client.query<LogRow>(
        `SELECT * FROM complaint_log
         WHERE complaint_id = $1 AND actor_id = $2 AND action = 'moderate'
           AND (payload->>'moderationVersion')::int = $3 + 1`,
        [complaintId, staffId, moderationVersion],
      );
      const found = {
        ...{ complaint, knownRevision, files: files.rows.map(toFile) },
        saved: saved.rows[0] ? toLogEntry(saved.rows[0]) : null,
      };
      return work(found, (decision) => saveDecision(client, decision));
    });
  }
}

/** Only the columns of moderation, which no other statement changes (MT-2). */
async function saveDecision(client: pg.PoolClient, { complaint, files, log }: Decision) {
  const { id, moderationStatus, moderationVersion } = complaint;
  const { rowCount } = await client.query(
    `UPDATE complaint SET moderation_status = $2, moderation_version = $3
     WHERE id = $1 AND moderation_version = $3 - 1`,
    [id, moderationStatus, moderationVersion],
  );
  if (rowCount !== 1) throw new Error('The complaint was moderated without its lock');
  await client.query(
    `UPDATE complaint_media m SET is_hidden = f.hidden
     FROM unnest($2::uuid[], $3::boolean[]) AS f (id, hidden)
     WHERE m.complaint_id = $1 AND m.media_id = f.id`,
    [id, files.map((file) => file.id), files.map(({ hidden }) => hidden)],
  );
  await insertLog(client, log);
}
