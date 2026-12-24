import pg from 'pg';

function open(config: pg.PoolConfig): pg.Pool {
  const pool = new pg.Pool(config);
  // Without a listener, losing an idle connection would stop the process.
  pool.on('error', () => console.error(JSON.stringify({ service: 'geo-service', error: 'db' })));
  return pool;
}

export const openPool = (connectionString: string): pg.Pool => open({ connectionString });

/**
 * For queries of the public that may be slow. The database itself stops a statement at the time
 * limit, and waiting for a free connection takes no longer than that either. So one statement
 * takes at most twice the limit.
 */
export const openLimitedPool = (connectionString: string, timeoutMs: number): pg.Pool =>
  open({
    connectionString,
    statement_timeout: timeoutMs,
    connectionTimeoutMillis: timeoutMs,
    // Compiling a query takes longer than running it here: 55 of 80 ms in the largest search.
    options: '-c jit=off',
  });
