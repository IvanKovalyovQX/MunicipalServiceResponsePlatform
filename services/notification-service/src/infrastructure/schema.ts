import type { EmailTemplate } from '@msrp/contracts/internal';
import { integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

const instant = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

/** The table is created by the SQL in `drizzle/`. */
export const delivery = pgTable('delivery', {
  eventId: uuid('event_id').primaryKey(),
  correlationId: uuid('correlation_id').notNull(),
  kind: text('kind').$type<EmailTemplate>().notNull(),
  referenceId: uuid('reference_id').notNull(),
  status: text('status').$type<'PENDING' | 'SENT' | 'CANCELLED' | 'FAILED'>().notNull(),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: instant('next_attempt_at').notNull(),
  lastErrorCode: text('last_error_code'),
  createdAt: instant('created_at').notNull(),
  sentAt: instant('sent_at'),
});
