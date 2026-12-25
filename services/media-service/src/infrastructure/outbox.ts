import { randomUUID } from 'node:crypto';
import type { DomainEvent, EventData } from '@msrp/contracts/events';
import type { Clock } from '@msrp/service-kit';
import type { OutboxStore } from '@msrp/service-kit/events';
import type pg from 'pg';
import { inTransaction } from './database.ts';

type MediaEvent = 'media.ready.v1' | 'media.failed.v1';

/** In the transaction of the change that the event is about. */
export async function addEvent<Type extends MediaEvent>(
  client: pg.PoolClient,
  type: Type,
  data: EventData[Type],
  correlationId: string,
  now: Date,
): Promise<void> {
  await client.query(
    `INSERT INTO outbox (id, type, payload, correlation_id, occurred_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [randomUUID(), type, data, correlationId, now],
  );
}

interface OutboxRow {
  readonly id: string;
  readonly type: string;
  readonly payload: object;
  readonly correlation_id: string;
  readonly occurred_at: Date;
}

export const outboxStore = (pool: pg.Pool, clock: Clock): OutboxStore => ({
  publishBatch: (limit, publish) =>
    inTransaction(pool, async (client) => {
      const { rows } = await client.query<OutboxRow>(
        `SELECT id, type, payload, correlation_id, occurred_at FROM outbox
         WHERE published_at IS NULL ORDER BY occurred_at LIMIT $1 FOR UPDATE SKIP LOCKED`,
        [limit],
      );
      for (const row of rows) {
        await publish({
          eventId: row.id,
          type: row.type,
          occurredAt: row.occurred_at.toISOString(),
          correlationId: row.correlation_id,
          data: row.payload,
        } as DomainEvent);
      }
      await client.query('UPDATE outbox SET published_at = $2 WHERE id = ANY ($1)', [
        rows.map(({ id }) => id),
        clock.now(),
      ]);
      return rows.length;
    }),
});
