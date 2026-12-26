import pg from 'pg';

function open(config: pg.PoolConfig): pg.Pool {
  const pool = new pg.Pool({ connectionTimeoutMillis: 2_000, ...config });
  // Without listeners, losing a connection, idle or in use, would stop the process.
  pool.on('error', () =>
    console.error(JSON.stringify({ service: 'catalog-service', error: 'db' })),
  );
  pool.on('connect', (client) => client.on('error', () => undefined));
  return pool;
}

/** The second limit is for a connection that was lost silently: the server cannot answer then. */
const limits = (ms: number) => ({ statement_timeout: ms, query_timeout: ms + 500 });

/** Callers wait 3 to 5 seconds for an answer, so a read gives up before that. */
export const openReadPool = (connectionString: string): pg.Pool =>
  open({ connectionString, max: 10, ...limits(2_000) });

/** For admins, who must not wait for the one connection of a synchronisation run. */
export const openAdminPool = (connectionString: string): pg.Pool =>
  open({ connectionString, max: 4, ...limits(2_000) });

/** One connection: it holds the lock of a run and does its writes. */
export const openWritePool = (connectionString: string, limitMs = 10_000): pg.Pool =>
  open({ connectionString, max: 1, ...limits(limitMs) });
