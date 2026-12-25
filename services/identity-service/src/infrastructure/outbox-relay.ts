import {
  COMPLAINT_ACCOUNTS_QUEUE,
  COMPLAINT_STAFF_QUEUE,
  MEDIA_QUEUE,
  NOTIFICATION_ACCOUNTS_QUEUE,
  NOTIFICATION_QUEUE,
  type DomainEvent,
} from '@msrp/contracts/events';
import type { Clock } from '@msrp/service-kit';
import { OutboxRelay as Relay, type OutboxStore } from '@msrp/service-kit/events';
import { asc, inArray, isNull } from 'drizzle-orm';
import type { Database } from './database.ts';
import { outbox } from './schema.ts';

type OutboxRow = typeof outbox.$inferSelect;

/** The message as consumers receive it. Holds only IDs. */
export const toEvent = (row: OutboxRow) =>
  ({
    eventId: row.id,
    type: row.type,
    occurredAt: row.occurredAt.toISOString(),
    correlationId: row.correlationId,
    data: row.payload,
  }) as DomainEvent;

const outboxStore = (db: Database, clock: Clock): OutboxStore => ({
  publishBatch: (limit, publish) =>
    db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(outbox)
        .where(isNull(outbox.publishedAt))
        .orderBy(asc(outbox.occurredAt))
        .limit(limit)
        .for('update', { skipLocked: true });
      for (const row of rows) await publish(toEvent(row));
      if (rows.length > 0) {
        const ids = rows.map(({ id }) => id);
        await tx.update(outbox).set({ publishedAt: clock.now() }).where(inArray(outbox.id, ids));
      }
      return rows.length;
    }),
});

/** The shared relay with the outbox of this service and the queues that take its events. */
export class OutboxRelay extends Relay {
  constructor(db: Database, rabbitUrl: string, clock: Clock) {
    super({
      service: 'identity-service',
      store: outboxStore(db, clock),
      rabbitUrl,
      queues: [
        ...[NOTIFICATION_QUEUE, NOTIFICATION_ACCOUNTS_QUEUE, MEDIA_QUEUE],
        ...[COMPLAINT_ACCOUNTS_QUEUE, COMPLAINT_STAFF_QUEUE],
      ],
    });
  }
}
