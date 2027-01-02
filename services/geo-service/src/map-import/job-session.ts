import { setTimeout as delay } from 'node:timers/promises';
import type pg from 'pg';
import { UPDATE_LIMIT_MS } from '../domain/map-update.ts';

/** How long the database works on one statement, and on the whole transaction of a job. */
export const JOB_DATABASE_LIMITS = {
  statement_timeout: 10 * 60_000,
  transaction_timeout: UPDATE_LIMIT_MS,
  // A statement of a job that is gone ends soon.
  client_connection_check_interval: 5_000,
} as const;

/** Both processes name the connection of a job like this, so that it can be ended from outside. */
export const jobName = (updateId: string) => `map-update-${updateId}`;

/** The one connection of a job. */
export const jobConnection = (connectionString: string, updateId: string): pg.ClientConfig => ({
  ...{ connectionString, application_name: jobName(updateId) },
  options: Object.entries(JOB_DATABASE_LIMITS)
    .map(([name, ms]) => `-c ${name}=${ms}`)
    .join(' '),
});

export interface HeldUpdate {
  readonly id: string;
  readonly holder: string;
}

/** Where the state of a job is stored: an update of a map, or a publication of borders. */
export const JOB_TABLES = {
  update: 'osm_import.map_update',
  borders: 'osm_import.boundary_publication',
} as const;
export type JobKind = keyof typeof JOB_TABLES;

const LOCK_RETRY_MS = 2_000;

/** The staging tables are shared with the command, so one import uses them at a time. */
export async function takeStaging(
  db: pg.ClientBase,
  update: HeldUpdate,
  wait: (ms: number) => Promise<unknown> = delay,
  kind: JobKind = 'update',
): Promise<void> {
  const setWaiting = (isWaiting: boolean) =>
    db.query(
      `UPDATE ${JOB_TABLES[kind]} SET waiting_for_import = $3 WHERE id = $1 AND holder = $2`,
      [...[update.id, update.holder], isWaiting],
    );
  for (let hasWaited = false; ; hasWaited = true) {
    const { rows } = await db.query<{ taken: boolean }>(
      `SELECT pg_try_advisory_lock(hashtext('osm-import')) AS taken`,
    );
    if (rows[0]?.taken) {
      if (hasWaited) await setWaiting(false);
      return;
    }
    if (!hasWaited) await setWaiting(true);
    await wait(LOCK_RETRY_MS);
  }
}
