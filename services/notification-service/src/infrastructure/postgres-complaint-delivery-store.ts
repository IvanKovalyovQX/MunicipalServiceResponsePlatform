import { randomUUID } from 'node:crypto';
import { and, asc, eq, lte, notInArray } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type pg from 'pg';
import type {
  ComplaintDeliveryStore,
  NewComplaintNotice,
  NoticeOutcome,
  Outcome,
} from '../application/ports.ts';
import type { ComplaintDelivery, ComplaintNotice } from '../domain/complaint-notice.ts';
import { inTransaction } from './postgres-delivery-store.ts';
import { complaintDelivery, complaintNotice } from './schema.ts';

/** A statement takes a limited number of values, and a complaint any number of subscribers. */
const ROWS_AT_ONCE = 1_000;

/** The columns that every table of notices and emails changes in the same way. */
export const changes = (outcome: Exclude<Outcome, { status: 'SENT' }> | { attempts: number }) => ({
  attempts: outcome.attempts,
  ...('nextAttemptAt' in outcome && { nextAttemptAt: outcome.nextAttemptAt }),
  ...('errorCode' in outcome && { lastErrorCode: outcome.errorCode }),
});

/**
 * A row stays locked until its outcome is saved: other instances skip it, and after a crash the
 * database releases it at once.
 */
export class PostgresComplaintDeliveryStore implements ComplaintDeliveryStore {
  readonly #pool: pg.Pool;
  readonly #db: NodePgDatabase;

  constructor(pool: pg.Pool) {
    this.#pool = pool;
    this.#db = drizzle(pool);
  }

  async add(added: NewComplaintNotice): Promise<void> {
    await this.#db
      .insert(complaintNotice)
      .values({ ...added, status: 'PENDING', nextAttemptAt: added.createdAt })
      .onConflictDoNothing({ target: complaintNotice.eventId });
  }

  nextNotice(
    now: Date,
    handle: (notice: ComplaintNotice) => Promise<NoticeOutcome>,
  ): Promise<boolean> {
    return inTransaction(this.#pool, async (tx) => {
      const [due] = await tx
        .select()
        .from(complaintNotice)
        .where(and(eq(complaintNotice.status, 'PENDING'), lte(complaintNotice.nextAttemptAt, now)))
        .orderBy(asc(complaintNotice.nextAttemptAt))
        .limit(1)
        .for('update', { skipLocked: true });
      if (!due) return false;

      const outcome = await handle(due);
      const residentIds = outcome.status === 'EXPANDED' ? outcome.residentIds : [];
      for (let from = 0; from < residentIds.length; from += ROWS_AT_ONCE) {
        await tx.insert(complaintDelivery).values(
          residentIds.slice(from, from + ROWS_AT_ONCE).map((residentId) => ({
            ...{ id: randomUUID(), eventId: due.eventId, residentId },
            ...{ status: 'PENDING' as const, nextAttemptAt: now },
          })),
        );
      }
      await tx
        .update(complaintNotice)
        .set({ status: outcome.status, ...changes(outcome) })
        .where(eq(complaintNotice.eventId, due.eventId));
      return true;
    });
  }

  nextDelivery(
    now: Date,
    skip: readonly string[],
    handle: (delivery: ComplaintDelivery) => Promise<Outcome>,
  ): Promise<boolean> {
    return inTransaction(this.#pool, async (tx) => {
      const [due] = await tx
        .select({
          id: complaintDelivery.id,
          residentId: complaintDelivery.residentId,
          attempts: complaintDelivery.attempts,
          notice: complaintNotice,
        })
        .from(complaintDelivery)
        .innerJoin(complaintNotice, eq(complaintNotice.eventId, complaintDelivery.eventId))
        .where(
          and(
            eq(complaintDelivery.status, 'PENDING'),
            lte(complaintDelivery.nextAttemptAt, now),
            notInArray(complaintDelivery.id, [...skip]),
          ),
        )
        .orderBy(asc(complaintDelivery.nextAttemptAt))
        .limit(1)
        .for('update', { of: complaintDelivery, skipLocked: true });
      if (!due?.residentId) return false;

      const { id, residentId, attempts, notice } = due;
      const outcome = await handle({ ...notice, id, residentId, attempts });
      await tx
        .update(complaintDelivery)
        .set({
          status: outcome.status,
          ...changes(outcome),
          ...(outcome.status === 'SENT' && { sentAt: outcome.sentAt }),
          // Q-6: the resident is known only while the email waits.
          ...(outcome.status !== 'PENDING' && { residentId: null }),
        })
        .where(eq(complaintDelivery.id, id));
      return true;
    });
  }

  async forget(residentId: string): Promise<void> {
    await this.#db
      .update(complaintDelivery)
      .set({ status: 'CANCELLED', residentId: null })
      .where(eq(complaintDelivery.residentId, residentId));
  }
}
