import { randomUUID } from 'node:crypto';
import { and, asc, eq, lte } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type pg from 'pg';
import type { Outcome } from '../application/ports.ts';
import type {
  NewThresholdNotice,
  ThresholdNoticeOutcome,
  ThresholdStore,
} from '../application/threshold-ports.ts';
import type { ThresholdDelivery, ThresholdNotice } from '../domain/threshold-email.ts';
import { changes } from './postgres-complaint-delivery-store.ts';
import { inTransaction } from './postgres-delivery-store.ts';
import { thresholdDelivery, thresholdNotice } from './schema.ts';

/** A row stays locked until its outcome is saved, as those of the emails about complaints. */
export class PostgresThresholdStore implements ThresholdStore {
  readonly #pool: pg.Pool;
  readonly #db: NodePgDatabase;

  constructor(pool: pg.Pool) {
    this.#pool = pool;
    this.#db = drizzle(pool);
  }

  async add(added: NewThresholdNotice): Promise<void> {
    await this.#db
      .insert(thresholdNotice)
      .values({ ...added, status: 'PENDING', nextAttemptAt: added.createdAt })
      .onConflictDoNothing({ target: thresholdNotice.eventId });
  }

  nextNotice(
    now: Date,
    handle: (notice: ThresholdNotice) => Promise<ThresholdNoticeOutcome>,
  ): Promise<boolean> {
    return inTransaction(this.#pool, async (tx) => {
      const [due] = await tx
        .select()
        .from(thresholdNotice)
        .where(and(eq(thresholdNotice.status, 'PENDING'), lte(thresholdNotice.nextAttemptAt, now)))
        .orderBy(asc(thresholdNotice.nextAttemptAt))
        .limit(1)
        .for('update', { skipLocked: true });
      if (!due) return false;

      const outcome = await handle(due);
      const staffIds = outcome.status === 'EXPANDED' ? outcome.staffIds : [];
      if (staffIds.length > 0) {
        await tx.insert(thresholdDelivery).values(
          staffIds.map((staffId) => ({
            ...{ id: randomUUID(), eventId: due.eventId, staffId },
            ...{ status: 'PENDING' as const, nextAttemptAt: now },
          })),
        );
      }
      await tx
        .update(thresholdNotice)
        .set({ status: outcome.status, ...changes(outcome) })
        .where(eq(thresholdNotice.eventId, due.eventId));
      return true;
    });
  }

  nextDelivery(
    now: Date,
    handle: (delivery: ThresholdDelivery) => Promise<Outcome>,
  ): Promise<boolean> {
    return inTransaction(this.#pool, async (tx) => {
      const [due] = await tx
        .select({
          id: thresholdDelivery.id,
          staffId: thresholdDelivery.staffId,
          attempts: thresholdDelivery.attempts,
          notice: thresholdNotice,
        })
        .from(thresholdDelivery)
        .innerJoin(thresholdNotice, eq(thresholdNotice.eventId, thresholdDelivery.eventId))
        .where(
          and(eq(thresholdDelivery.status, 'PENDING'), lte(thresholdDelivery.nextAttemptAt, now)),
        )
        .orderBy(asc(thresholdDelivery.nextAttemptAt))
        .limit(1)
        .for('update', { of: thresholdDelivery, skipLocked: true });
      if (!due?.staffId) return false;

      const { id, staffId, attempts, notice } = due;
      const outcome = await handle({ ...notice, id, staffId, attempts });
      await tx
        .update(thresholdDelivery)
        .set({
          status: outcome.status,
          ...changes(outcome),
          ...(outcome.status === 'SENT' && { sentAt: outcome.sentAt }),
          // The controller is known only while the email waits.
          ...(outcome.status !== 'PENDING' && { staffId: null }),
        })
        .where(eq(thresholdDelivery.id, id));
      return true;
    });
  }
}
