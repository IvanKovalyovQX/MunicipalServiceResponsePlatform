import type { ComplaintResult, EmailTemplate } from '@msrp/contracts/internal';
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

export const complaintNotice = pgTable('complaint_notice', {
  eventId: uuid('event_id').primaryKey(),
  correlationId: uuid('correlation_id').notNull(),
  kind: text('kind').$type<ComplaintResult>().notNull(),
  complaintId: uuid('complaint_id').notNull(),
  resolutionNo: integer('resolution_no'),
  status: text('status').$type<'PENDING' | 'EXPANDED' | 'CANCELLED' | 'FAILED'>().notNull(),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: instant('next_attempt_at').notNull(),
  lastErrorCode: text('last_error_code'),
  createdAt: instant('created_at').notNull(),
});

export const complaintDelivery = pgTable('complaint_delivery', {
  /** Also the Message-ID. */
  id: uuid('id').primaryKey(),
  eventId: uuid('event_id').notNull(),
  /** Known only while the email waits. */
  residentId: uuid('resident_id'),
  status: text('status').$type<'PENDING' | 'SENT' | 'CANCELLED' | 'FAILED'>().notNull(),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: instant('next_attempt_at').notNull(),
  lastErrorCode: text('last_error_code'),
  sentAt: instant('sent_at'),
});

export const thresholdNotice = pgTable('threshold_notice', {
  eventId: uuid('event_id').primaryKey(),
  correlationId: uuid('correlation_id').notNull(),
  cityId: uuid('city_id').notNull(),
  unitId: uuid('unit_id').notNull(),
  active: integer('active').notNull(),
  overdue: integer('overdue').notNull(),
  thresholdPercent: integer('threshold_percent').notNull(),
  status: text('status').$type<'PENDING' | 'EXPANDED' | 'CANCELLED' | 'FAILED'>().notNull(),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: instant('next_attempt_at').notNull(),
  lastErrorCode: text('last_error_code'),
  createdAt: instant('created_at').notNull(),
});

export const thresholdDelivery = pgTable('threshold_delivery', {
  /** Also the Message-ID. */
  id: uuid('id').primaryKey(),
  eventId: uuid('event_id').notNull(),
  /** Known only while the email waits. */
  staffId: uuid('staff_id'),
  status: text('status').$type<'PENDING' | 'SENT' | 'CANCELLED' | 'FAILED'>().notNull(),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: instant('next_attempt_at').notNull(),
  lastErrorCode: text('last_error_code'),
  sentAt: instant('sent_at'),
});
