import pg from 'pg';

const LIMIT_MS = 5_000;
/** Shared by the queue, the history and the health check. */
export const MOST_CONNECTIONS = 5;

export function openPool(connectionString: string): pg.Pool {
  const pool = new pg.Pool({
    connectionString,
    max: MOST_CONNECTIONS,
    connectionTimeoutMillis: 2_000,
    statement_timeout: LIMIT_MS,
    // For a connection that was lost silently: the server cannot answer then.
    query_timeout: LIMIT_MS + 500,
  });
  // Without listeners, losing a connection, idle or in use, would stop the process.
  pool.on('error', () =>
    console.error(JSON.stringify({ service: 'analytics-service', level: 'error', error: 'db' })),
  );
  pool.on('connect', (client) => client.on('error', () => undefined));
  return pool;
}

/** A connection whose rollback failed is closed: nobody knows what it still holds. */
export async function inTransaction<T>(
  pool: pg.Pool,
  work: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  let isBroken = false;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {
      isBroken = true;
    });
    throw error;
  } finally {
    client.release(isBroken);
  }
}
