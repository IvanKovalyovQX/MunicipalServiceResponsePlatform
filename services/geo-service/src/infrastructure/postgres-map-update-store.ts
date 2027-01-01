import type pg from 'pg';
import type {
  MapUpdateChange,
  MapUpdateSnapshot,
  MapUpdateStore,
  StoredMapUpdate,
} from '../application/map-update.ts';
import { MAP_DATA_VERSION, type LocalizedText } from '../domain/map.ts';
import { answered, inTransaction } from './admin-database.ts';

interface CityRow {
  readonly cityId: string;
  readonly cityName: LocalizedText;
  readonly enabled: boolean;
  readonly hasSource: boolean;
  readonly mapPublishedAt: Date | null;
  readonly newestReleaseId: string | null;
  readonly isStaged: boolean;
  readonly seenAt: Date | null;
}
/** With an update of this city, or the one that runs in any city. All empty without both. */
type FoundRow = CityRow &
  (
    | { readonly id: null }
    | (StoredMapUpdate & { readonly ofCity: string; readonly ofCityName: LocalizedText })
  );

/**
 * One statement, so everything is of one moment. Between two of them a job could end, and its new
 * report would be judged by old facts.
 */
const FIND = `SELECT c.id AS "cityId", c.name AS "cityName", c.status = 'ACTIVE' AS enabled,
    c.osm_relation_id IS NOT NULL AS "hasSource",
    r.published_at AS "mapPublishedAt", r.id AS "newestReleaseId",
    -- Every import replaces all staged rows of a city, and only an update marks them.
    COALESCE((SELECT bool_and(d.update_id IS NOT DISTINCT FROM own.id)
      FROM osm_import.district d WHERE d.city_id = c.id), false) AS "isStaged",
    (SELECT seen_at FROM osm_import.map_update_process) AS "seenAt",
    u.id, u.city_id AS "ofCity", its.name AS "ofCityName", u.state, u.started_by AS "startedBy",
    u.started_at AS "startedAt", u.finished_at AS "finishedAt", u.lease_until AS "leaseUntil",
    u.waiting_for_import AS "waitingForImport", u.failure_code AS "failureCode",
    u.failure_districts AS "failureDistricts", u.report, u.release_id AS "releaseId",
    u.data_version AS "dataVersion"
  FROM city c
  LEFT JOIN osm_import.map_update own ON own.city_id = c.id
  LEFT JOIN LATERAL (
    SELECT id, published_at FROM map_release WHERE city_id = c.id
    ORDER BY published_at DESC LIMIT 1
  ) r ON true
  LEFT JOIN osm_import.map_update u
    ON u.city_id = c.id OR u.state IN ('QUEUED', 'PREPARING')
  LEFT JOIN city its ON its.id = u.city_id
  WHERE c.id = $1`;

async function find(
  db: pg.Pool | pg.PoolClient,
  cityId: string,
): Promise<MapUpdateSnapshot | null> {
  const { rows } = await db.query<FoundRow>(FIND, [cityId]);
  const [row] = rows;
  if (!row) return null;
  const updates = rows.flatMap((it) => (it.id === null ? [] : [it]));
  const running = updates.find(({ state }) => state === 'QUEUED' || state === 'PREPARING');
  const { enabled, hasSource, mapPublishedAt, newestReleaseId, isStaged, seenAt } = row;
  return {
    city: { id: row.cityId, name: row.cityName, enabled, hasSource, mapPublishedAt },
    facts: { isStaged, newestReleaseId, dataVersion: MAP_DATA_VERSION },
    update: updates.find(({ ofCity }) => ofCity === row.cityId) ?? null,
    running: running ? { ...running, cityId: running.ofCity, cityName: running.ofCityName } : null,
    seenAt,
  };
}

export class PostgresMapUpdateStore implements MapUpdateStore {
  constructor(private readonly pool: pg.Pool) {}

  read = (cityId: string) => answered(find(this.pool, cityId));

  inCity<T>(cityId: string, work: (change: MapUpdateChange) => Promise<T>): Promise<T | null> {
    return inTransaction(this.pool, async (client) => {
      await client.query(`SELECT pg_advisory_xact_lock(hashtext('map-update'))`);
      // The job does not wait for its turn, so without this it could end after the look.
      await client.query('SELECT 1 FROM osm_import.map_update ORDER BY city_id FOR UPDATE');
      const found = await find(client, cityId);
      if (!found) return null;
      return work({
        found,
        fail: async (updateId, code, at) => {
          await client.query(
            `UPDATE osm_import.map_update
             SET state = 'FAILED', failure_code = $2, finished_at = $3, holder = NULL
             WHERE id = $1 AND state IN ('QUEUED', 'PREPARING')`,
            [updateId, code, at],
          );
        },
        start: async ({ id, startedBy, at }) => {
          await client.query('DELETE FROM osm_import.map_update WHERE city_id = $1', [cityId]);
          await client.query(
            `INSERT INTO osm_import.map_update (city_id, id, state, started_by, started_at)
             VALUES ($1, $2, 'QUEUED', $3, $4)`,
            [cityId, id, startedBy, at],
          );
        },
        cancel: async (updateId, at) => {
          await client.query(
            `UPDATE osm_import.map_update
             SET state = 'CANCELLED', finished_at = $2, holder = NULL, report = NULL
             WHERE id = $1 AND state IN ('QUEUED', 'PREPARING', 'READY')`,
            [updateId, at],
          );
        },
      });
    });
  }
}
