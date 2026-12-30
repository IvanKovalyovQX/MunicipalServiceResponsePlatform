import { randomUUID } from 'node:crypto';
import type { Clock } from '@msrp/service-kit';
import type pg from 'pg';
import type {
  Attempt,
  Claim,
  NewAttempt,
  SaveReads,
  SaveRequest,
  SubmissionStore,
} from '../application/submission-store.ts';
import type { LocalDay } from '../domain/local-day.ts';
import type { Change } from '../domain/transitions.ts';
import { insertComplaint, insertLog } from './complaint-rows.ts';
import { inTransaction } from './database.ts';
import { addEvent } from './outbox.ts';
import { isErased, lockResident } from './resident-lock.ts';

/** Longer than any request and shorter than the time before recovery (spec 4.4). */
const LEASE = `interval '6 seconds'`;
/** Recovery gives a lease back itself. This one ends only after a crash. */
const RECOVERY_LEASE = `interval '30 seconds'`;
const IS_FREE = '(lease_until IS NULL OR lease_until < now())';
const RECOVERY_BATCH = 100;
/** A repeat then begins a new attempt, with another complaint ID. */
const WITHOUT_KEY = 'author_id = NULL, idempotency_key = NULL, request_hash = NULL';
/** Longer than an assertion about a session stays valid. */
const ERASED_FOR = `interval '10 minutes'`;

interface SubmissionRow {
  readonly id: string;
  readonly complaint_id: string;
  readonly state: 'RUNNING' | 'RELEASED' | 'SAVED';
  readonly request_hash: string | null;
  readonly number: number | null;
}

const FILES_OF = `ARRAY(SELECT media_id FROM complaint_media f
  WHERE f.complaint_id = submission.complaint_id ORDER BY position)::text[] AS media_ids`;
interface ClaimedRow {
  readonly id: string;
  readonly complaint_id: string;
  readonly state: SubmissionRow['state'];
  readonly media_ids: string[];
}

const countSubmitted = async (
  client: pg.Pool | pg.PoolClient,
  citizenId: string,
  cityId: string,
  { start, end }: LocalDay,
): Promise<number> => {
  const { rows } = await client.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM complaint
     WHERE author_id = $1 AND city_id = $2 AND created_at >= $3 AND created_at < $4`,
    [citizenId, cityId, start, end],
  );
  return rows[0]?.count ?? 0;
};

export class PostgresSubmissionStore implements SubmissionStore {
  constructor(
    private readonly pool: pg.Pool,
    private readonly clock: Clock,
  ) {}

  async claim(citizenId: string, key: string, hash: string): Promise<Claim> {
    // Without a lock: the request that has the lease may be holding the row.
    const { rows } = await this.pool.query<SubmissionRow>(
      `SELECT s.id, s.complaint_id, s.state, s.request_hash, c.number
       FROM submission s LEFT JOIN complaint c ON c.id = s.complaint_id
       WHERE s.author_id = $1 AND s.idempotency_key = $2`,
      [citizenId, key],
    );
    const [found] = rows;
    if (!found) return { kind: 'NONE' };
    const isSame = found.request_hash === hash;
    if (found.state === 'SAVED') {
      if (!isSame || found.number === null) return { kind: 'REUSED' };
      return { kind: 'SAVED', id: found.complaint_id, number: found.number };
    }
    const attempt = await this.take(
      `UPDATE submission SET lease_token = $2, lease_until = now() + ${LEASE}, updated_at = now()
         ${isSame ? '' : `, ${WITHOUT_KEY}`}
       WHERE id = $1 AND state = 'RUNNING' AND author_id = $3 AND ${IS_FREE}
       RETURNING id, complaint_id, state, ${FILES_OF}`,
      found.id,
      [citizenId],
    );
    if (!attempt) return { kind: 'BUSY' };
    return { kind: isSame ? 'RESUMED' : 'REPLACED', attempt: attempt.attempt };
  }

  countSubmitted(citizenId: string, cityId: string, day: LocalDay): Promise<number> {
    return countSubmitted(this.pool, citizenId, cityId, day);
  }

  begin({
    citizenId,
    key,
    hash,
    cityId,
    media,
  }: NewAttempt): Promise<Attempt | 'TAKEN' | 'ERASED'> {
    return inTransaction(this.pool, async (client) => {
      await lockResident(client, citizenId);
      if (await isErased(client, citizenId)) return 'ERASED';
      const [id, complaintId, leaseToken] = [randomUUID(), randomUUID(), randomUUID()];
      const { rowCount } = await client.query(
        `INSERT INTO submission (id, author_id, idempotency_key, request_hash, complaint_id,
           city_id, state, lease_token, lease_until, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, 'RUNNING', $7, now() + ${LEASE}, now())
         ON CONFLICT (author_id, idempotency_key) DO NOTHING`,
        [id, citizenId, key, hash, complaintId, cityId, leaseToken],
      );
      if (rowCount === 0) return 'TAKEN';
      const mediaIds = media.map((file) => file.id);
      await client.query(
        `INSERT INTO complaint_media (complaint_id, media_id, position, media_type, kind, status)
         SELECT $1, id, position, type, 'REPORT', 'PROCESSING'
         FROM unnest($2::uuid[], $3::text[]) WITH ORDINALITY AS f (id, type, position)`,
        [complaintId, mediaIds, media.map(({ type }) => type)],
      );
      return { id, complaintId, leaseToken, mediaIds, isResumed: false };
    });
  }

  save(
    attempt: Attempt,
    { citizenId, city, facts, correlationId, leftMs }: SaveRequest,
    build: (reads: SaveReads) => Promise<Change>,
  ): Promise<Change | 'LOST' | 'ERASED'> {
    return inTransaction(this.pool, async (client) => {
      const limit = String(Math.max(1, Math.round(leftMs())));
      await client.query(`SELECT set_config('transaction_timeout', $1, true)`, [limit]);
      // One lock for the deletion of the account and for the daily limit of every city.
      await lockResident(client, citizenId);
      if (await isErased(client, citizenId)) return 'ERASED';
      const { rowCount } = await client.query(
        `UPDATE submission SET state = 'SAVED', lease_token = NULL, lease_until = NULL,
           updated_at = now()
         WHERE id = $1 AND lease_token = $2 AND state = 'RUNNING'`,
        [attempt.id, attempt.leaseToken],
      );
      if (rowCount === 0) return 'LOST';
      const change = await build({
        countSubmitted: (day) => countSubmitted(client, citizenId, city.id, day),
        nextNumber: async () => {
          const { rows } = await client.query<{ number: number }>(
            `SELECT nextval('complaint_number')::int AS number`,
          );
          if (!rows[0]) throw new Error('No number');
          return rows[0].number;
        },
      });
      const { complaint, log } = change;
      await insertComplaint(client, complaint);
      await insertLog(client, log);
      // Usually known already. Without it the page would be missing until the next reading.
      await client.query(
        `INSERT INTO city (id, published, timezone, synced_at) VALUES ($1, true, $2, now())
         ON CONFLICT DO NOTHING`,
        [city.id, city.timezone],
      );
      // An event may have come first: READY and FAILED are final.
      for (const { id, status, reason } of facts) {
        if (status !== 'READY' && status !== 'FAILED') continue;
        await client.query(
          `UPDATE complaint_media SET status = $3, reason = $4
           WHERE complaint_id = $1 AND media_id = $2 AND status = 'PROCESSING'`,
          [complaint.id, id, status, status === 'FAILED' ? (reason ?? 'PROCESSING_FAILED') : null],
        );
      }
      const { id: complaintId, cityId, districtId, categoryId, unitId } = complaint;
      const data = { complaintId, cityId, districtId, categoryId, unitId };
      const event = { type: 'complaint.created.v1', data } as const;
      // The time of the complaint: statistics count it in the period of its submission.
      await addEvent(client, event, correlationId, complaint.createdAt);
      return change;
    });
  }

  async giveUp({ id, leaseToken }: Attempt): Promise<boolean> {
    const { rowCount } = await this.pool.query(
      `UPDATE submission SET lease_until = now() + ${LEASE}, ${WITHOUT_KEY}
       WHERE id = $1 AND lease_token = $2 AND state = 'RUNNING'`,
      [id, leaseToken],
    );
    return rowCount === 1;
  }

  async free({ id, leaseToken }: Attempt, { keepsAge } = { keepsAge: false }): Promise<void> {
    await this.pool.query(
      `UPDATE submission SET lease_token = NULL, lease_until = NULL
         ${keepsAge ? '' : ', updated_at = now()'}
       WHERE id = $1 AND lease_token = $2 AND state <> 'SAVED'`,
      [id, leaseToken],
    );
  }

  async retire({ id, leaseToken }: Attempt): Promise<void> {
    await this.pool.query(
      `UPDATE submission SET state = 'RELEASED', lease_token = NULL, lease_until = NULL,
         updated_at = now()
       WHERE id = $1 AND lease_token = $2 AND state = 'RUNNING'`,
      [id, leaseToken],
    );
  }

  async remove({ id, leaseToken }: Attempt): Promise<void> {
    await this.pool.query(
      `WITH gone AS (
         DELETE FROM submission WHERE id = $1 AND lease_token = $2 AND state <> 'SAVED'
         RETURNING complaint_id)
       DELETE FROM complaint_media USING gone
       WHERE complaint_media.complaint_id = gone.complaint_id`,
      [id, leaseToken],
    );
  }

  async findAbandoned(seconds: number): Promise<string[]> {
    const { rows } = await this.pool.query<{ id: string }>(
      `SELECT id FROM submission
       WHERE state <> 'SAVED' AND updated_at < now() - make_interval(secs => $1) AND ${IS_FREE}
       ORDER BY updated_at LIMIT ${RECOVERY_BATCH}`,
      [seconds],
    );
    return rows.map(({ id }) => id);
  }

  claimAbandoned(id: string, seconds: number) {
    // The state says it already. Releasing the files of a complaint could not be undone.
    return this.take(
      `UPDATE submission SET lease_token = $2, lease_until = now() + ${RECOVERY_LEASE},
         ${WITHOUT_KEY}
       WHERE id = $1 AND state <> 'SAVED' AND updated_at < now() - make_interval(secs => $3)
         AND ${IS_FREE}
         AND NOT EXISTS (SELECT 1 FROM complaint c WHERE c.id = submission.complaint_id)
       RETURNING id, complaint_id, state, ${FILES_OF}`,
      id,
      [seconds],
    );
  }

  async forgetErased(): Promise<void> {
    await this.pool.query(`DELETE FROM erased_citizen WHERE erased_at < now() - ${ERASED_FOR}`);
  }

  private async take(update: string, id: string, values: unknown[]) {
    const leaseToken = randomUUID();
    const { rows } = await this.pool.query<ClaimedRow>(update, [id, leaseToken, ...values]);
    const [row] = rows;
    if (!row) return null;
    const { complaint_id: complaintId, media_ids: mediaIds, state } = row;
    return {
      attempt: { id, complaintId, leaseToken, mediaIds, isResumed: true },
      isReleased: state === 'RELEASED',
    };
  }
}
