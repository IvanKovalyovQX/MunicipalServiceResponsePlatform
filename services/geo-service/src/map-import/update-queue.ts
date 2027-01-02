import type pg from 'pg';
import { REPORT_LIFE_MS, TAKE_LIMIT_MS, UPDATE_LIMIT_MS } from '../domain/map-update.ts';
import { JOB_TABLES, jobName } from './job-session.ts';
import type { NewestRelease } from './saved-data.ts';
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
    const { rows } = await this.pool.query<Omit<TakenUpdate, 'kind'>>(
      `UPDATE osm_import.map_update
       SET state = CASE state WHEN 'QUEUED' THEN 'PREPARING' ELSE 'PUBLISHING' END,
         holder = $1, lease_until = $2
       WHERE (state = 'QUEUED' AND started_at > $3) OR (state = 'CONFIRMED' AND confirmed_at > $4)
       RETURNING id, holder, city_id AS "cityId", started_at AS "startedAt",
         confirmed_at AS "confirmedAt"`,
      [holder, leaseUntil, before(now, UPDATE_LIMIT_MS), before(now, TAKE_LIMIT_MS)],
    );
    if (rows[0]) return { kind: 'update', ...rows[0] };
    const { rows: borders } = await this.pool.query<Omit<TakenUpdate, 'kind'>>(
      `UPDATE osm_import.boundary_publication
       SET state = 'PUBLISHING', holder = $1, lease_until = $2
       WHERE state = 'CONFIRMED' AND confirmed_at > $3
       RETURNING id, holder, city_id AS "cityId", confirmed_at AS "startedAt",
         confirmed_at AS "confirmedAt"`,
      [holder, leaseUntil, before(now, TAKE_LIMIT_MS)],
    );
    return borders[0] ? { kind: 'borders', ...borders[0] } : null;
  }

  async renew({ id, holder, kind }: TakenUpdate, leaseUntil: Date): Promise<boolean> {
    const { rowCount } = await this.pool.query(
      `UPDATE ${JOB_TABLES[kind]} SET lease_until = $3
       WHERE id = $1 AND holder = $2 AND state IN ('PREPARING', 'PUBLISHING')`,
      [id, holder, leaseUntil],
    );
    return rowCount === 1;
  }

  async fail(
    { id, holder, kind }: TakenUpdate,
    { code, districts }: Parameters<UpdateQueue['fail']>[1],
    now: Date,
  ): Promise<boolean> {
    if (kind === 'borders') {
      const { rowCount } = await this.pool.query(
        `UPDATE osm_import.boundary_publication
         SET state = 'FAILED', failure_code = $3, finished_at = $4, holder = NULL,
           lease_until = NULL, waiting_for_import = false
         WHERE id = $1 AND holder = $2 AND state = 'PUBLISHING'`,
        [id, holder, code, now],
      );
      return rowCount === 1;
    }
    const { rowCount } = await this.pool.query(
      `UPDATE osm_import.map_update
       SET state = 'FAILED', failure_code = $3, failure_districts = $4, finished_at = $5,
         holder = NULL, lease_until = NULL, waiting_for_import = false
       WHERE id = $1 AND holder = $2 AND state IN ('PREPARING', 'PUBLISHING')`,
      [id, holder, code, districts.length > 0 ? JSON.stringify(districts) : null, now],
    );
    return rowCount === 1;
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
       WHERE state IN ('QUEUED', 'PREPARING', 'CONFIRMED', 'PUBLISHING')
         OR (state = 'READY' AND finished_at > $1)
       UNION ALL
       SELECT id FROM osm_import.boundary_publication WHERE state IN ('CONFIRMED', 'PUBLISHING')`,
      [before(now, REPORT_LIFE_MS)],
    );
    return rows.map(({ id }) => id);
  }

  /** For the saved download, so it names the release whose data the newest one shows. */
  async newestRelease(cityId: string): Promise<NewestRelease | null> {
    const { rows } = await this.pool.query<NewestRelease>(
      `SELECT c.osm_download_name AS "downloadName", (
         SELECT COALESCE(data_release_id, id) FROM map_release WHERE city_id = c.id ORDER BY published_at DESC LIMIT 1
       ) AS "releaseId"
       FROM city c WHERE c.id = $1`,
      [cityId],
    );
    return rows[0] ?? null;
  }
}
