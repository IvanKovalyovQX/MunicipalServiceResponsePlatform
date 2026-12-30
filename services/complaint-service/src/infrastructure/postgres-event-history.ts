import { ANALYTICS_COMPLAINTS_QUEUE } from '@msrp/contracts/events';
import type { ComplaintEventPage } from '@msrp/contracts/internal';
import type pg from 'pg';
import type { EventHistory } from '../application/event-history.ts';

interface Row {
  readonly id: string;
  readonly type: string;
  readonly payload: Record<string, never>;
  readonly correlation_id: string;
  readonly occurred_at: Date;
}

/** The outbox is the history: its rows are never deleted (ARCHITECTURE.md 3). */
export class PostgresEventHistory implements EventHistory {
  constructor(private readonly pool: pg.Pool) {}

  async read(after: string | null, limit: number): Promise<ComplaintEventPage> {
    // Older rows about a submission hold a time that is some milliseconds later than the complaint.
    const { rows } = await this.pool.query<Row>(
      `SELECT o.id, o.type, o.payload, o.correlation_id,
         COALESCE(CASE WHEN o.type = 'complaint.created.v1' THEN
           (SELECT c.created_at FROM complaint c WHERE c.id = (o.payload->>'complaintId')::uuid)
         END, o.occurred_at) AS occurred_at
       FROM outbox o
       WHERE o.type = ANY ($1) AND ($2::uuid IS NULL OR o.id > $2)
       ORDER BY o.id LIMIT $3`,
      [ANALYTICS_COMPLAINTS_QUEUE.bindings, after, limit],
    );
    const events = rows.map((row) => ({
      eventId: row.id,
      type: row.type,
      occurredAt: row.occurred_at.toISOString(),
      correlationId: row.correlation_id,
      data: row.payload,
    }));
    return { events, next: rows.length === limit ? (rows.at(-1)?.id ?? null) : null };
  }
}
