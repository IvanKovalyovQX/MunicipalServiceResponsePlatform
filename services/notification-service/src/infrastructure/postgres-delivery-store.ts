import { and, asc, eq, lte, notInArray, sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import type { DeliveryStore, NewDelivery, Outcome } from '../application/ports.ts';
import type { Delivery } from '../domain/delivery.ts';
import { delivery } from './schema.ts';

/** `onError` receives the loss of a connection that is not running a query. */
export function createPool(
  connectionString: string,
  onError: (error: Error) => void,
  max = 10,
): pg.Pool {
  const pool = new pg.Pool({
    connectionString,
    max,
    connectionTimeoutMillis: 5_000,
    query_timeout: 10_000,
    keepAlive: true,
    // Replaces a connection that hangs without being closed.
    maxLifetimeSeconds: 300,
  });
  pool.on('error', onError);
  // The pool stops listening to a connection that is in use. While an email is being sent no query
  // runs on it, so without this listener losing the database at that moment would end the process.
  pool.on('connect', (client) => client.on('error', () => undefined));
  return pool;
}

/**
 * `transaction` of drizzle 0.45 on a pool never releases the connection when `BEGIN` fails, so
 * each outage would use up part of the pool. After an error the connection is not used again.
 */
export async function inTransaction<T>(
  pool: pg.Pool,
  run: (tx: Pick<NodePgDatabase, 'select' | 'update' | 'insert'>) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  let failed = true;
  try {
    const result = await drizzle(client).transaction(run);
    failed = false;
    return result;
  } finally {
    client.release(failed);
  }
}

export class PostgresDeliveryStore implements DeliveryStore {
  readonly #pool: pg.Pool;
  readonly #db: NodePgDatabase;

  constructor(pool: pg.Pool) {
    this.#pool = pool;
    this.#db = drizzle(pool);
  }

  async add(added: NewDelivery): Promise<void> {
    await this.#db
      .insert(delivery)
      .values({ ...added, status: 'PENDING', nextAttemptAt: added.createdAt })
      .onConflictDoNothing({ target: delivery.eventId });
  }

  /**
   * The row stays locked until the outcome is saved. Other instances skip it, and after a crash
   * the database releases it at once, so no lease time has to be chosen.
   */
  handleNextDue(
    now: Date,
    skip: readonly string[],
    handle: (delivery: Delivery) => Promise<Outcome>,
  ): Promise<boolean> {
    return inTransaction(this.#pool, async (tx) => {
      const [due] = await tx
        .select()
        .from(delivery)
        .where(
          and(
            eq(delivery.status, 'PENDING'),
            lte(delivery.nextAttemptAt, now),
            notInArray(delivery.eventId, [...skip]),
          ),
        )
        .orderBy(asc(delivery.nextAttemptAt))
        .limit(1)
        .for('update', { skipLocked: true });
      if (!due) return false;

      const outcome = await handle(due);
      await tx
        .update(delivery)
        .set({
          status: outcome.status,
          attempts: outcome.attempts,
          ...(outcome.status === 'SENT' && { sentAt: outcome.sentAt }),
          ...(outcome.status === 'PENDING' && { nextAttemptAt: outcome.nextAttemptAt }),
          ...('errorCode' in outcome && { lastErrorCode: outcome.errorCode }),
        })
        .where(eq(delivery.eventId, due.eventId));
      return true;
    });
  }

  async ping(): Promise<void> {
    await this.#db.execute(sql`SELECT 1`);
  }
}
