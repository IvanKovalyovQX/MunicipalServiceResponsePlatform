import type { Clock } from '@msrp/service-kit';
import type pg from 'pg';
import { inTransaction } from './database.ts';

/** An event that was applied before changes nothing. */
export function once(
  pool: pg.Pool,
  clock: Clock,
  eventId: string,
  work: (client: pg.PoolClient) => Promise<unknown>,
): Promise<void> {
  return inTransaction(pool, async (client) => {
    const { rowCount } = await client.query(
      `INSERT INTO processed_event (event_id, processed_at) VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [eventId, clock.now()],
    );
    if (rowCount !== 0) await work(client);
  });
}
