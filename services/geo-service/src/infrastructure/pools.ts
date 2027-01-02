import pg from 'pg';

function open(config: pg.PoolConfig): pg.Pool {
  const pool = new pg.Pool(config);
  // Without a listener, losing an idle connection would stop the process.
  pool.on('error', () => console.error(JSON.stringify({ service: 'geo-service', error: 'db' })));
  return pool;
}

/** Losing a connection in the middle of a transaction would stop the process too. */
function guarded(pool: pg.Pool): pg.Pool {
  pool.on('connect', (client) => client.on('error', () => undefined));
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

/** For the import process: its signs of life and the states of updates, never the work itself. */
export const openImportPool = (connectionString: string): pg.Pool =>
  open({
    ...{ connectionString, max: 2, connectionTimeoutMillis: 5_000 },
    ...{ statement_timeout: 5_000, query_timeout: 6_000 },
  });

/** The one connection of a job, which `import-job.ts` opens. */
export const JOB_CONNECTIONS = 1;

/**
 * For admins, whose changes wait for a map import. The second limit is for a connection that was
 * lost silently: the server cannot answer then.
 */
export const openAdminPool = (connectionString: string): pg.Pool =>
  guarded(
    open({
      ...{ connectionString, max: 2, connectionTimeoutMillis: 1_000 },
      ...{ statement_timeout: 2_000, query_timeout: 2_500 },
    }),
  );

/** For what a draft of boundaries would change. One at a time, beside the changes of admins. */
export const openChangesPool = (connectionString: string): pg.Pool =>
  guarded(
    open({
      ...{ connectionString, max: 1, connectionTimeoutMillis: 1_000 },
      ...{ statement_timeout: 3_000, query_timeout: 3_500 },
    }),
  );
