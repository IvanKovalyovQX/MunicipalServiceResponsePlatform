import { describeError, ProblemError } from '@msrp/service-kit';
import type pg from 'pg';
import { unavailable } from '../application/problems.ts';

/**
 * C-2. With one second to get a connection an admin request ends within 4 seconds. The gateway
 * waits 5, so nothing is saved after the admin has been told that it was not.
 */
export const ADMIN_LIMITS = { lockMs: 2_000, statementMs: 2_000, transactionMs: 3_000 } as const;

/** A lock, a statement or a transaction took too long, or the server has no room or is stopping. */
const BUSY = new Set(['55P03', '57014', '25P04', '53300', '57P01', '57P02', '57P03']);
/** What `pg` says without a code. */
const LOST =
  /^(Connection terminated|timeout exceeded when trying to connect|Query read timeout|Client has encountered a connection error)/;

function isUnavailable(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const { code } = error as { code?: unknown };
  if (typeof code !== 'string') return LOST.test(error.message);
  // Class 08 is a connection of PostgreSQL, the others are those of the network.
  return BUSY.has(code) || code.startsWith('08') || /^E[A-Z]+$/.test(code);
}

/** A database that cannot be used now is a 503, which may be tried again. A fault stays a 500. */
export async function answered<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof ProblemError || !isUnavailable(error)) throw error;
    const service = 'geo-service';
    console.error(JSON.stringify({ service, level: 'error', error: describeError(error) }));
    throw unavailable();
  }
}

export interface TransactionOptions {
  readonly begin: string;
  readonly limits: Readonly<Record<keyof typeof ADMIN_LIMITS, number>>;
}
const CHANGE: TransactionOptions = { begin: 'BEGIN', limits: ADMIN_LIMITS };

/** All or nothing, within the limits. */
export function inTransaction<T>(
  pool: pg.Pool,
  work: (client: pg.PoolClient) => Promise<T>,
  options = CHANGE,
): Promise<T> {
  return answered(run(pool, work, options));
}

async function run<T>(
  pool: pg.Pool,
  work: (client: pg.PoolClient) => Promise<T>,
  { begin, limits }: TransactionOptions,
): Promise<T> {
  const client = await pool.connect();
  let isBroken = false;
  try {
    await client.query(begin);
    await client.query(
      `SELECT set_config('lock_timeout', $1, true), set_config('statement_timeout', $2, true),
         set_config('transaction_timeout', $3, true)`,
      [limits.lockMs, limits.statementMs, limits.transactionMs].map(String),
    );
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    if (error instanceof ProblemError) {
      await client.query('ROLLBACK').catch(() => {
        isBroken = true;
      });
    } else {
      // The state of the connection is not known. Closing it undoes the transaction, and does not
      // wait for a server that may no longer answer.
      isBroken = true;
    }
    throw error;
  } finally {
    client.release(isBroken);
  }
}
