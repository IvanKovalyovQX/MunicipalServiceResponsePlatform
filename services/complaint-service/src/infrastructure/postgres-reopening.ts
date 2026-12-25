import type pg from 'pg';
import type { OwnedComplaint, ReopeningKey, ReopeningStore } from '../application/reopening.ts';
import type { Complaint } from '../domain/complaint.ts';
import type { Change } from '../domain/transitions.ts';
import { toComplaint, toLogEntry, type ComplaintRow, type LogRow } from './complaint-rows.ts';
import { inTransaction } from './database.ts';
import { holdComplaint, limitTransaction } from './locked-complaint.ts';
import { isErased, lockResident } from './resident-lock.ts';
import { saveChange } from './save-change.ts';

type Queries = Pick<pg.Pool, 'query'>;

export class PostgresReopeningStore implements ReopeningStore {
  constructor(private readonly pool: pg.Pool) {}

  async find(key: ReopeningKey): Promise<OwnedComplaint> {
    const { rows } = await this.pool.query<ComplaintRow>('SELECT * FROM complaint WHERE id = $1', [
      key.complaintId,
    ]);
    return ownedBy(this.pool, key, rows[0] ? toComplaint(rows[0]) : null);
  }

  underLock<T>(
    key: ReopeningKey & { readonly leftMs: () => number },
    work: (
      found: OwnedComplaint,
      save: (change: Change, correlationId: string) => Promise<void>,
    ) => Promise<T>,
  ): Promise<T | 'ERASED'> {
    return inTransaction(this.pool, async (client) => {
      await limitTransaction(client, key.leftMs);
      // In the order in which the deletion of an account takes them.
      await lockResident(client, key.citizenId);
      if (await isErased(client, key.citizenId)) return 'ERASED';
      const found = await ownedBy(client, key, await holdComplaint(client, key.complaintId));
      return work(found, (change, correlationId) => saveChange(client, change, correlationId));
    });
  }
}

/** The log names no resident, but only the author can ever have reopened the complaint. */
async function ownedBy(
  db: Queries,
  { citizenId, complaintId, version }: ReopeningKey,
  complaint: Complaint | null,
): Promise<OwnedComplaint> {
  if (complaint?.authorId !== citizenId) return { complaint: null, saved: null };
  const { rows } = await db.query<LogRow>(
    `SELECT * FROM complaint_log
     WHERE complaint_id = $1 AND action = 'reopen' AND (payload->>'version')::int = $2 + 1`,
    [complaintId, version],
  );
  return { complaint, saved: rows[0] ? toLogEntry(rows[0]) : null };
}
