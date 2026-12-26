import { randomUUID } from 'node:crypto';
import type { Clock } from '@msrp/service-kit';
import type pg from 'pg';
import { toChangeEvent } from '../application/change-event.ts';
import type { OverdueStore } from '../application/mark-overdue.ts';
import { markOverdue, type Change } from '../domain/transitions.ts';
import { insertLog, toComplaint, type ComplaintRow } from './complaint-rows.ts';
import { inTransaction } from './database.ts';
import { addEvent } from './outbox.ts';

/** Not `saveChange`: that one expects a new version, and this change does not make one. */
async function savePriority(client: pg.PoolClient, change: Change): Promise<void> {
  const { rowCount } = await client.query(
    `UPDATE complaint SET is_priority = true
     WHERE id = $1 AND version = $2 AND NOT is_priority`,
    [change.complaint.id, change.complaint.version],
  );
  if (rowCount !== 1) throw new Error('The complaint was changed without its lock');
  await insertLog(client, change.log);
  // No request has caused it, so it starts a chain of its own.
  await addEvent(client, toChangeEvent(change), randomUUID(), change.log.createdAt);
}

export const overdueStore = (pool: pg.Pool, clock: Clock): OverdueStore => ({
  markBatch: (limit, after) =>
    inTransaction(pool, async (client) => {
      const now = clock.now();
      // A row that somebody is working on is left for the next run, so the job never waits for one.
      const { rows } = await client.query<ComplaintRow>(
        `SELECT * FROM complaint
         WHERE status IN ('OPEN', 'IN_PROGRESS') AND NOT is_priority AND due_at <= $1
           ${after ? 'AND (due_at, id) > ($3, $4)' : ''}
         ORDER BY due_at, id LIMIT $2 FOR UPDATE SKIP LOCKED`,
        [now, limit, ...(after ? [after.dueAt, after.id] : [])],
      );
      let marked = 0;
      const failed = [];
      for (const row of rows) {
        await client.query('SAVEPOINT one');
        try {
          const change = markOverdue(toComplaint(row), { now: () => now });
          if (change) {
            await savePriority(client, change);
            marked++;
          }
          await client.query('RELEASE SAVEPOINT one');
        } catch (error) {
          // Fails on a lost connection, and then the whole batch does.
          await client.query('ROLLBACK TO SAVEPOINT one');
          failed.push({ complaintId: row.id, error });
        }
      }
      const last = rows.at(-1);
      return {
        ...{ found: rows.length, marked, failed },
        last: last ? { dueAt: last.due_at, id: last.id } : null,
      };
    }),
});
