import { randomUUID } from 'node:crypto';
import type { MediaKind } from '@msrp/contracts';
import type pg from 'pg';
import type { Job, Outcome } from '../application/ports.ts';
import { after, DAY_MS, MAX_ATTEMPTS } from '../domain/media.ts';
import { inTransaction } from './database.ts';
import { addEvent } from './outbox.ts';

const ENDED = 'lease_token = NULL, lease_until = NULL, next_attempt_at = NULL, original_key = NULL';

/** Processing as rows with a lease. Only the holder of the current token can save a result. */
export class PostgresJobStore {
  constructor(
    protected readonly pool: pg.Pool,
    private readonly leaseSeconds: number,
  ) {}

  async claim(kind: MediaKind, now: Date): Promise<Job | null> {
    const token = randomUUID();
    // The account that was served last, or is being served, waits longest (DF-15).
    const { rows } = await this.pool.query<{ id: string; limit_bytes: string; attempts: number }>(
      `UPDATE media SET attempts = attempts + 1, lease_token = $3, lease_until = $4,
         next_attempt_at = NULL, last_claimed_at = $2
       WHERE id = (
         SELECT m.id FROM media m
         WHERE m.kind = $1 AND m.status = 'PROCESSING' AND m.deleted_at IS NULL
           AND m.attempts < ${MAX_ATTEMPTS}
           AND (m.lease_until IS NULL OR m.lease_until <= $2)
           AND (m.next_attempt_at IS NULL OR m.next_attempt_at <= $2)
         ORDER BY (
           SELECT max(greatest(o.last_claimed_at, o.finished_at, o.lease_until)) FROM media o
           WHERE o.kind = m.kind AND o.owner_type = m.owner_type AND o.owner_id = m.owner_id
         ) NULLS FIRST, m.completed_at, m.id
         LIMIT 1 FOR UPDATE OF m SKIP LOCKED)
       RETURNING id, limit_bytes, attempts`,
      [kind, now, token, after(now, this.leaseSeconds * 1000)],
    );
    const [row] = rows;
    if (!row) return null;
    return {
      mediaId: row.id,
      kind,
      limitBytes: Number(row.limit_bytes),
      attempt: row.attempts,
      token,
      correlationId: randomUUID(),
    };
  }

  async renew({ mediaId, token }: Job, now: Date): Promise<boolean> {
    const { rowCount } = await this.pool.query(
      `UPDATE media SET lease_until = $3
       WHERE id = $1 AND lease_token = $2 AND status = 'PROCESSING' AND deleted_at IS NULL`,
      [mediaId, token, after(now, this.leaseSeconds * 1000)],
    );
    return rowCount === 1;
  }

  /** Can be repeated: the answer to an earlier COMMIT may have been lost. */
  finish(job: Job, outcome: Outcome, now: Date): Promise<boolean> {
    const { mediaId, token, correlationId } = job;
    const isReady = outcome.status === 'READY';
    return inTransaction(this.pool, async (client) => {
      const { rowCount } = await client.query(
        `UPDATE media SET status = $3, reason = $4, checksum = $5, file_key = $6,
           preview_key = $7, finished_at = $8, ${ENDED}
         WHERE id = $1 AND lease_token = $2 AND status = 'PROCESSING' AND deleted_at IS NULL`,
        [
          ...[mediaId, token, outcome.status, isReady ? null : outcome.reason],
          ...(isReady
            ? [outcome.checksum, outcome.fileKey, outcome.previewKey]
            : [null, null, null]),
          now,
        ],
      );
      if (rowCount !== 1) return isSaved(client, job, outcome);
      if (isReady) await addEvent(client, 'media.ready.v1', { mediaId }, correlationId, now);
      else {
        const data = { mediaId, reason: outcome.reason };
        await addEvent(client, 'media.failed.v1', data, correlationId, now);
      }
      return true;
    });
  }

  async postpone({ mediaId, token }: Job, next: Date, keepsAttempt: boolean): Promise<void> {
    await this.pool.query(
      `UPDATE media SET lease_token = NULL, lease_until = NULL, next_attempt_at = $3,
         attempts = attempts - $4
       WHERE id = $1 AND lease_token = $2`,
      [mediaId, token, next, keepsAttempt ? 0 : 1],
    );
  }

  /** After a crash of the last attempt nobody is left to say that the file failed. */
  failOverdue(now: Date): Promise<string[]> {
    return inTransaction(this.pool, async (client) => {
      const { rows } = await client.query<{ id: string }>(
        `UPDATE media SET status = 'FAILED', reason = 'PROCESSING_FAILED', finished_at = $1, ${ENDED}
         WHERE status = 'PROCESSING' AND deleted_at IS NULL
           AND (expires_at IS NULL OR expires_at > $1)
           AND (completed_at <= $2
             OR (attempts >= ${MAX_ATTEMPTS} AND lease_until <= $1))
         RETURNING id`,
        [now, after(now, -DAY_MS)],
      );
      for (const { id: mediaId } of rows) {
        const data = { mediaId, reason: 'PROCESSING_FAILED' } as const;
        await addEvent(client, 'media.failed.v1', data, randomUUID(), now);
      }
      return rows.map(({ id }) => id);
    });
  }
}

/** Did an earlier call save this very result? Attempts of a file have different keys. */
async function isSaved(client: pg.PoolClient, job: Job, outcome: Outcome): Promise<boolean> {
  const isReady = outcome.status === 'READY';
  const { rowCount } = await client.query(
    `SELECT 1 FROM media
     WHERE id = $1 AND attempts = $2 AND status = $3 AND deleted_at IS NULL
       AND file_key IS NOT DISTINCT FROM $4 AND reason IS NOT DISTINCT FROM $5`,
    [
      ...[job.mediaId, job.attempt, outcome.status],
      ...(isReady ? [outcome.fileKey, null] : [null, outcome.reason]),
    ],
  );
  return rowCount === 1;
}
