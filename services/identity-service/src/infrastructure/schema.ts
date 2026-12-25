import type { AccessRequestStatus, Locale, StaffRole, StaffStatus } from '@msrp/contracts';
import type { DomainEvent } from '@msrp/contracts/events';
import type { AccountType, EmailTemplate } from '@msrp/contracts/internal';
import { bigint, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import type { ChallengeKind } from '../domain/challenge.ts';

/** Constraints and indexes are in `drizzle/`. This file only describes columns for queries. */
const time = (name: string) => timestamp(name, { withTimezone: true });

export const citizen = pgTable('citizen', {
  id: uuid('id').primaryKey(),
  email: text('email'),
  emailVerifiedAt: time('email_verified_at'),
  passwordHash: text('password_hash'),
  locale: text('locale').$type<Locale>(),
  createdAt: time('created_at'),
  deletedAt: time('deleted_at'),
});

export const citizenIdentity = pgTable('citizen_identity', {
  provider: text('provider').notNull(),
  subject: text('subject').notNull(),
  citizenId: uuid('citizen_id').notNull(),
});

export const staff = pgTable('staff', {
  id: uuid('id').primaryKey(),
  email: text('email').notNull(),
  passwordHash: text('password_hash'),
  name: text('name').notNull(),
  status: text('status').$type<StaffStatus>().notNull(),
  locale: text('locale').$type<Locale>().notNull(),
  totpSecret: text('totp_secret'),
  totpKeyId: text('totp_key_id'),
  totpEnrolledAt: time('totp_enrolled_at'),
  totpLastStep: bigint('totp_last_step', { mode: 'number' }),
  createdAt: time('created_at').notNull(),
  /** Grows with every change of the access: blocking, unblocking, role, city or units. */
  revision: integer('revision').notNull().default(1),
});

export const staffRole = pgTable('staff_role', {
  staffId: uuid('staff_id').notNull(),
  role: text('role').$type<StaffRole>().notNull(),
  cityId: uuid('city_id'),
  unitId: uuid('unit_id'),
});

export const recoveryCode = pgTable('recovery_code', {
  staffId: uuid('staff_id').notNull(),
  codeHash: text('code_hash').notNull(),
  usedAt: time('used_at'),
});

export const accessRequest = pgTable('access_request', {
  id: uuid('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull(),
  cityId: uuid('city_id'),
  role: text('role').$type<StaffRole>().notNull(),
  unitIds: uuid('unit_ids').array().notNull(),
  locale: text('locale').$type<Locale>().notNull(),
  status: text('status').$type<AccessRequestStatus>().notNull(),
  reason: text('reason'),
  decidedBy: uuid('decided_by'),
  decidedAt: time('decided_at'),
  createdAt: time('created_at').notNull(),
});

export const session = pgTable('session', {
  id: uuid('id').primaryKey(),
  tokenHash: text('token_hash').notNull(),
  accountId: uuid('account_id').notNull(),
  accountType: text('account_type').$type<AccountType>().notNull(),
  createdAt: time('created_at').notNull(),
  lastSeenAt: time('last_seen_at').notNull(),
  expiresAt: time('expires_at').notNull(),
  revokedAt: time('revoked_at'),
});

export const authChallenge = pgTable('auth_challenge', {
  id: uuid('id').primaryKey(),
  tokenHash: text('token_hash').notNull(),
  staffId: uuid('staff_id').notNull(),
  kind: text('kind').$type<ChallengeKind>().notNull(),
  attempts: integer('attempts').notNull().default(0),
  expiresAt: time('expires_at').notNull(),
  consumedAt: time('consumed_at'),
});

export const emailRequest = pgTable('email_request', {
  id: uuid('id').primaryKey(),
  kind: text('kind').$type<EmailTemplate>().notNull(),
  accountType: text('account_type').$type<AccountType>().notNull(),
  accountId: uuid('account_id'),
  accessRequestId: uuid('access_request_id'),
  recipient: text('recipient'),
  locale: text('locale').$type<Locale>().notNull(),
  returnTo: text('return_to'),
  linkHours: integer('link_hours'),
  expiresAt: time('expires_at'),
  usedAt: time('used_at'),
  cancelledAt: time('cancelled_at'),
  createdAt: time('created_at').notNull(),
});

export type AuditAction = 'APPROVE' | 'REJECT' | 'BLOCK' | 'UNBLOCK' | 'CHANGE_ROLE' | 'RESET_2FA';

export const staffAuditLog = pgTable('staff_audit_log', {
  id: uuid('id').primaryKey(),
  actorId: uuid('actor_id'),
  subjectType: text('subject_type').$type<'STAFF' | 'ACCESS_REQUEST'>().notNull(),
  subjectId: uuid('subject_id').notNull(),
  action: text('action').$type<AuditAction>().notNull(),
  old: jsonb('old').notNull(),
  new: jsonb('new').notNull(),
  createdAt: time('created_at').notNull(),
});

export const outbox = pgTable('outbox', {
  id: uuid('id').primaryKey(),
  type: text('type').$type<DomainEvent['type']>().notNull(),
  payload: jsonb('payload').$type<DomainEvent['data']>().notNull(),
  correlationId: uuid('correlation_id').notNull(),
  occurredAt: time('occurred_at').notNull(),
  publishedAt: time('published_at'),
});
