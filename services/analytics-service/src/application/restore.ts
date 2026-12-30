import { openPool } from '../infrastructure/database.ts';
import { PostgresFactStore } from '../infrastructure/postgres-fact-store.ts';

/**
 * Empties the facts of a restored database, also "complete" and "last read". The next start of the
 * service builds them from the restored complaints. Only the restore calls this, while no service
 * runs. All or nothing; other tables are not touched.
 */
export async function emptyRestoredFacts(databaseUrl: string): Promise<void> {
  const pool = openPool(databaseUrl);
  try {
    await new PostgresFactStore(pool).clear();
  } finally {
    await pool.end();
  }
}
