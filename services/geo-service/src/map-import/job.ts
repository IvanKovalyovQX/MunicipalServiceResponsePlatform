import { setTimeout as delay } from 'node:timers/promises';
import type { Clock } from '@msrp/service-kit';
import type pg from 'pg';
import { MAP_DATA_VERSION } from '../domain/map.ts';
import { UPDATE_LIMIT_MS } from '../domain/map-update.ts';
import { countChanges } from './count.ts';
import { extractFeatures } from './domain/features.ts';
import type { OverpassAnswer } from './domain/osm.ts';
import { matchObjects } from './publish.ts';
import { UpdateFailure } from './source-check.ts';
import { stageCity } from './stage.ts';

/** How long the database works on one statement, and on the whole transaction of a job. */
export const JOB_DATABASE_LIMITS = {
  statement_timeout: 10 * 60_000,
  transaction_timeout: UPDATE_LIMIT_MS,
  // A statement of a job that is gone ends soon.
  client_connection_check_interval: 5_000,
} as const;

/** Both processes name the connection of a job like this, so that it can be ended from outside. */
export const jobName = (updateId: string) => `map-update-${updateId}`;

export interface JobSource {
  readonly osmRelationId: number;
  readonly districtAdminLevel: number;
}
export interface JobOptions {
  readonly update: { readonly id: string; readonly holder: string };
  readonly clock: Clock;
  readonly download: (city: JobSource) => Promise<OverpassAnswer>;
  readonly wait?: (ms: number) => Promise<unknown>;
}

const LOCK_RETRY_MS = 2_000;

/** The staging tables are shared with the command, so one import uses them at a time. */
async function takeStaging(db: pg.ClientBase, { update, wait = delay }: JobOptions) {
  const setWaiting = (isWaiting: boolean) =>
    db.query(
      'UPDATE osm_import.map_update SET waiting_for_import = $3 WHERE id = $1 AND holder = $2',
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

/**
 * Prepares one update: downloads, stages, compares and saves the report. All of it after the
 * download is one transaction, so an update that fails or is cancelled leaves nothing behind.
 * Live tables are only read. Returns false when the update is no longer held by this job.
 */
export async function runJob(db: pg.ClientBase, options: JobOptions): Promise<boolean> {
  const { update, clock } = options;
  const { rows } = await db.query<JobSource & { cityId: string }>(
    `SELECT c.id AS "cityId", c.osm_relation_id::float8 AS "osmRelationId",
       c.osm_district_level AS "districtAdminLevel"
     FROM osm_import.map_update u JOIN city c ON c.id = u.city_id
     WHERE u.id = $1 AND u.holder = $2 AND c.osm_relation_id IS NOT NULL`,
    [update.id, update.holder],
  );
  const [city] = rows;
  if (!city) return false;
  const { cityId } = city;

  const { elements, dataDate } = await options.download(city);
  const features = extractFeatures(elements);
  if (features.districts.length === 0) throw new UpdateFailure('NO_DISTRICTS');

  await takeStaging(db, options);
  await db.query('BEGIN');
  try {
    await stageCity(db, cityId, features);
    for (const table of ['district', 'object']) {
      await db.query(`UPDATE osm_import.${table} SET update_id = $2 WHERE city_id = $1`, [
        ...[cityId, update.id],
      ]);
    }
    await matchObjects(db, cityId);
    // As before a publication: without it the planner compares every pair of rows.
    await db.query('ANALYZE osm_import.object');
    const { rows: releases } = await db.query<{ id: string; published_at: Date }>(
      'SELECT id, published_at FROM map_release WHERE city_id = $1 ORDER BY published_at DESC LIMIT 1',
      [cityId],
    );
    const [release] = releases;
    const counted = await countChanges(db, cityId, {
      dataDate,
      mapPublishedAt: release?.published_at ?? null,
    });
    if (!counted.hasDistricts) throw new UpdateFailure('NO_DISTRICTS');
    if (counted.emptied.length > 0) throw new UpdateFailure('DISTRICT_EMPTIED', counted.emptied);

    const now = clock.now();
    const { rowCount } = await db.query(
      `UPDATE osm_import.map_update
       SET state = 'READY', finished_at = $3, report = $4, release_id = $5, data_version = $6,
         holder = NULL, lease_until = NULL, waiting_for_import = false
       WHERE id = $1 AND holder = $2 AND state = 'PREPARING' AND lease_until > $3 AND started_at > $7`,
      [
        ...[update.id, update.holder, now, counted.report, release?.id ?? null, MAP_DATA_VERSION],
        new Date(now.getTime() - UPDATE_LIMIT_MS),
      ],
    );
    await db.query(rowCount === 1 ? 'COMMIT' : 'ROLLBACK');
    return rowCount === 1;
  } catch (error) {
    // The connection may be gone, which undoes the transaction as well.
    await db.query('ROLLBACK').catch(() => undefined);
    throw error;
  }
}
