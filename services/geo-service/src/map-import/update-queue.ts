import type pg from 'pg';
import { REPORT_LIFE_MS, UPDATE_LIMIT_MS } from '../domain/map-update.ts';
import { jobName } from './job.ts';
import type { TakenUpdate, UpdateQueue } from './supervisor.ts';

const before = (now: Date, ms: number) => new Date(now.getTime() - ms);

/** Every change names the holder and the state, so a job that lost its update changes nothing. */
export class PostgresUpdateQueue implements UpdateQueue {
  constructor(private readonly pool: pg.Pool) {}

  async sign(now: Date): Promise<void> {
    await this.pool.query(
      `INSERT INTO osm_import.map_update_process (seen_at) VALUES ($1)
       ON CONFLICT (id) DO UPDATE SET seen_at = excluded.seen_at`,
      [now],
    );
  }

  async take(holder: string, now: Date, leaseUntil: Date): Promise<TakenUpdate | null> {
    const { rows } = await this.pool.query<TakenUpdate>(
      `UPDATE osm_import.map_update SET state = 'PREPARING', holder = $1, lease_until = $2
       WHERE state = 'QUEUED' AND started_at > $3
       RETURNING id, holder, started_at AS "startedAt"`,
      [holder, leaseUntil, before(now, UPDATE_LIMIT_MS)],
    );
    return rows[0] ?? null;
  }

  async renew({ id, holder }: TakenUpdate, leaseUntil: Date): Promise<boolean> {
    const { rowCount } = await this.pool.query(
      `UPDATE osm_import.map_update SET lease_until = $3
       WHERE id = $1 AND holder = $2 AND state = 'PREPARING'`,
      [id, holder, leaseUntil],
    );
    return rowCount === 1;
  }

  async fail(
    { id, holder }: TakenUpdate,
    { code, districts }: Parameters<UpdateQueue['fail']>[1],
    now: Date,
  ): Promise<void> {
    await this.pool.query(
      `UPDATE osm_import.map_update
       SET state = 'FAILED', failure_code = $3, failure_districts = $4, finished_at = $5,
         holder = NULL, lease_until = NULL, waiting_for_import = false
       WHERE id = $1 AND holder = $2 AND state = 'PREPARING'`,
      [id, holder, code, districts.length > 0 ? JSON.stringify(districts) : null, now],
    );
  }

  async endSessions(updateId: string): Promise<void> {
    await this.pool.query(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity
       WHERE application_name = $1 AND datname = current_database() AND usename = current_user`,
      [jobName(updateId)],
    );
  }

  async kept(now: Date): Promise<readonly string[]> {
    const { rows } = await this.pool.query<{ id: string }>(
      `SELECT id FROM osm_import.map_update
       WHERE state IN ('QUEUED', 'PREPARING') OR (state = 'READY' AND finished_at > $1)`,
      [before(now, REPORT_LIFE_MS)],
    );
    return rows.map(({ id }) => id);
  }
}
