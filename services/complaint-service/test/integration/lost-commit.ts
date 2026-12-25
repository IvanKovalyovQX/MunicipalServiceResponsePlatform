import type pg from 'pg';
import type { Instance } from './harness.ts';

/** The database commits the transaction with this statement, and its answer gets lost. */
export function loseNextCommitAnswer({ service }: Instance, statement: string): void {
  const { pool } = service;
  const connect = pool.connect.bind(pool) as () => Promise<pg.PoolClient>;
  Object.assign(pool, {
    connect: async (...callback: unknown[]) => {
      // `pool.query` asks for a connection in this way, and saving does not.
      if (callback.length > 0) return (connect as (...args: unknown[]) => unknown)(...callback);
      const client = await connect();
      const query = client.query.bind(client) as (...args: unknown[]) => Promise<unknown>;
      let isSaving = false;
      const release = client.release.bind(client);
      Object.assign(client, {
        query: async (...args: unknown[]) => {
          const result = await query(...args);
          if (String(args[0]).startsWith(statement)) isSaving = true;
          if (isSaving && args[0] === 'COMMIT') {
            Object.assign(pool, { connect });
            throw new Error('Connection terminated unexpectedly');
          }
          return result;
        },
        release: (isBroken?: boolean) => {
          Object.assign(client, { query, release });
          release(isBroken);
        },
      });
      return client;
    },
  });
}
