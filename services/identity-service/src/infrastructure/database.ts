import { ProblemError } from '@msrp/service-kit';
import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';

export type Database = NodePgDatabase;
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];
export type Connection = Database | Transaction;

export function openDatabase(connectionString: string): { db: Database; pool: pg.Pool } {
  const pool = new pg.Pool({ connectionString, max: 20, connectionTimeoutMillis: 3_000 });
  // Without a listener, losing an idle connection would stop the process.
  pool.on('error', () =>
    console.error(JSON.stringify({ service: 'identity-service', error: 'db' })),
  );
  // The same for a connection that is lost in the middle of a transaction.
  pool.on('connect', (client) => client.on('error', () => undefined));
  const db: Database = drizzle(pool);
  /**
   * drizzle 0.45 never returns the connection when `BEGIN` fails, so an outage would use up the
   * pool. After an unexpected error the connection is not used again.
   */
  db.transaction = async (run, config) => {
    const client = await pool.connect();
    let broken = true;
    try {
      const result = await drizzle(client).transaction(run, config);
      broken = false;
      return result;
    } catch (error) {
      broken = !(error instanceof ProblemError);
      throw error;
    } finally {
      client.release(broken);
    }
  };
  return { db, pool };
}

/** Waits for other transactions that work on the same name, for example an email address. */
export async function lockName(tx: Transaction, name: string): Promise<void> {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${name}, 0))`);
}
