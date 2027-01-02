import type pg from 'pg';
import type { EffectBasis } from '../application/map-effects.ts';
import type {
  DeadJobs,
  MapUpdateChange,
  MapUpdateSnapshot,
  MapUpdateStore,
  StoredMapUpdate,
  StoredPublication,
} from '../application/map-update.ts';
import { isPublishing } from '../domain/boundary-publication.ts';
import { MAP_DATA_VERSION, type LocalizedText } from '../domain/map.ts';
import { isRunning, RUNNING_STATES } from '../domain/map-update.ts';
import { answered, inTransaction } from './admin-database.ts';

interface CityRow {
  readonly cityId: string;
  readonly cityName: LocalizedText;
  readonly enabled: boolean;
  readonly hasSource: boolean;
  readonly mapPublishedAt: Date | null;
  readonly newestReleaseId: string | null;
  readonly mapDataVersion: number | null;
  /** Null without an update. */
  readonly isStaged: boolean | null;
  readonly seenAt: Date | null;
  readonly borders: readonly BordersRow[] | null;
}
/** From JSON, which has no dates. */
type BordersRow = Omit<StoredPublication, 'confirmedAt' | 'leaseUntil' | 'finishedAt'> & {
  readonly cityId: string;
  readonly cityName: LocalizedText;
  readonly confirmedAt: string;
  readonly leaseUntil: string | null;
  readonly finishedAt: string | null;
};
/** With an update of this city, or the one that runs in any city. All empty without both. */
type FoundRow = CityRow &
  (
    | { readonly id: null }
    | (StoredMapUpdate & { readonly ofCity: string; readonly ofCityName: LocalizedText })
  );

/** As in the index that allows one of them. */
const RUNNING = `(${RUNNING_STATES.map((state) => `'${state}'`).join(', ')})`;

/**
 * One statement, so everything is of one moment. Between two of them a job could end, and its new
 * report would be judged by old facts.
 */
const FIND = `SELECT c.id AS "cityId", c.name AS "cityName", c.status = 'ACTIVE' AS enabled,
    c.osm_relation_id IS NOT NULL AS "hasSource",
    r.published_at AS "mapPublishedAt", r.id AS "newestReleaseId",
    r.data_version AS "mapDataVersion",
    -- Every import replaces all staged rows of a city, and only an update marks them.
    -- They are replaced together, so one object tells it. A city has too many to read them all
    -- here, and the publication does before it changes anything. The order is that of an index,
    -- because without it the whole table could be read up to the first row of the city.
    COALESCE(own.state = 'READY'
      AND EXISTS (SELECT 1 FROM osm_import.district d WHERE d.city_id = c.id)
      AND NOT EXISTS (SELECT 1 FROM osm_import.district d
        WHERE d.city_id = c.id AND d.update_id IS DISTINCT FROM own.id)
      AND (SELECT o.update_id FROM osm_import.object o WHERE o.city_id = c.id
        ORDER BY o.osm_type, o.osm_id LIMIT 1) = own.id,
      false) AS "isStaged",
    (SELECT seen_at FROM osm_import.map_update_process) AS "seenAt",
    (SELECT json_agg(json_build_object('id', b.id, 'cityId', b.city_id, 'cityName', place.name,
        'state', b.state, 'confirmedBy', b.confirmed_by, 'confirmedAt', b.confirmed_at,
        'leaseUntil', b.lease_until, 'waitingForImport', b.waiting_for_import,
        'failureCode', b.failure_code, 'finishedAt', b.finished_at, 'notDrawn', b.not_drawn))
      FROM osm_import.boundary_publication b JOIN city place ON place.id = b.city_id
      WHERE b.city_id = c.id OR b.state IN ('CONFIRMED', 'PUBLISHING')) AS borders,
    u.id, u.city_id AS "ofCity", its.name AS "ofCityName", u.state, u.started_by AS "startedBy",
    u.started_at AS "startedAt", u.finished_at AS "finishedAt", u.lease_until AS "leaseUntil",
    u.waiting_for_import AS "waitingForImport", u.failure_code AS "failureCode",
    u.failure_districts AS "failureDistricts", u.report, u.release_id AS "releaseId",
    u.data_version AS "dataVersion", u.confirmed_by AS "confirmedBy",
    u.confirmed_at AS "confirmedAt", u.not_drawn AS "notDrawn"
  FROM city c
  LEFT JOIN osm_import.map_update own ON own.city_id = c.id
  LEFT JOIN LATERAL (
    SELECT id, published_at, data_version FROM map_release WHERE city_id = c.id
    ORDER BY published_at DESC LIMIT 1
  ) r ON true
  LEFT JOIN osm_import.map_update u
    ON u.city_id = c.id OR u.state IN ${RUNNING}
  LEFT JOIN city its ON its.id = u.city_id
  WHERE c.id = $1`;

/** One change after another on the whole platform. */
export async function lockMapUpdates(client: pg.PoolClient): Promise<void> {
  await client.query(`SELECT pg_advisory_xact_lock(hashtext('map-update'))`);
  // The job does not wait for its turn, so without this it could end after the look.
  await client.query('SELECT 1 FROM osm_import.map_update ORDER BY city_id FOR UPDATE');
  await client.query('SELECT 1 FROM osm_import.boundary_publication ORDER BY city_id FOR UPDATE');
}

const dateOf = (value: string | null) => (value === null ? null : new Date(value));
const toPublication = ({ confirmedAt, leaseUntil, finishedAt, ...row }: BordersRow) => ({
  ...{ ...row, confirmedAt: new Date(confirmedAt) },
  ...{ leaseUntil: dateOf(leaseUntil), finishedAt: dateOf(finishedAt) },
});

export const deadJobs = (client: pg.PoolClient): DeadJobs => ({
  fail: async (updateId, code, at) => {
    await client.query(
      `UPDATE osm_import.map_update
       SET state = 'FAILED', failure_code = $2, finished_at = $3, holder = NULL
       WHERE id = $1 AND state IN ${RUNNING}`,
      [updateId, code, at],
    );
  },
  failBorders: async (publicationId, code, at) => {
    await client.query(
      `UPDATE osm_import.boundary_publication
       SET state = 'FAILED', failure_code = $2, finished_at = $3, holder = NULL
       WHERE id = $1 AND state IN ('CONFIRMED', 'PUBLISHING')`,
      [publicationId, code, at],
    );
  },
});

export async function findMapUpdate(
  db: pg.Pool | pg.PoolClient,
  cityId: string,
): Promise<MapUpdateSnapshot | null> {
  const { rows } = await db.query<FoundRow>(FIND, [cityId]);
  const [row] = rows;
  if (!row) return null;
  const updates = rows.flatMap((it) => (it.id === null ? [] : [it]));
  const running = updates.find(({ state }) => isRunning(state));
  const borders = (row.borders ?? []).map(toPublication);
  const { enabled, hasSource, mapPublishedAt, newestReleaseId, seenAt } = row;
  const isMapOutdated = row.mapDataVersion !== null && row.mapDataVersion < MAP_DATA_VERSION;
  return {
    city: {
      ...{ id: row.cityId, name: row.cityName, enabled, hasSource, mapPublishedAt },
      isMapOutdated,
    },
    facts: { isStaged: row.isStaged ?? false, newestReleaseId, dataVersion: MAP_DATA_VERSION },
    update: updates.find(({ ofCity }) => ofCity === row.cityId) ?? null,
    running: running ? { ...running, cityId: running.ofCity, cityName: running.ofCityName } : null,
    borders: {
      last: borders.find((it) => it.cityId === row.cityId) ?? null,
      running: borders.find(({ state }) => isPublishing(state)) ?? null,
    },
    seenAt,
  };
}

export class PostgresMapUpdateStore implements MapUpdateStore {
  constructor(private readonly pool: pg.Pool) {}

  read = (cityId: string) => answered(findMapUpdate(this.pool, cityId));

  async effects(updateId: string): Promise<EffectBasis | null> {
    const { rows } = await answered(
      this.pool.query<{ effects: EffectBasis | null }>(
        'SELECT effects FROM osm_import.map_update WHERE id = $1',
        [updateId],
      ),
    );
    return rows[0]?.effects ?? null;
  }

  inCity<T>(cityId: string, work: (change: MapUpdateChange) => Promise<T>): Promise<T | null> {
    return inTransaction(this.pool, async (client) => {
      await lockMapUpdates(client);
      const found = await findMapUpdate(client, cityId);
      if (!found) return null;
      return work({
        found,
        ...deadJobs(client),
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
             SET state = 'CANCELLED', finished_at = $2, holder = NULL, report = NULL,
               effects = NULL
             WHERE id = $1 AND state IN ('QUEUED', 'PREPARING', 'READY')`,
            [updateId, at],
          );
        },
        confirm: async (updateId, { actorId, at }) => {
          await client.query(
            `UPDATE osm_import.map_update
             SET state = 'CONFIRMED', confirmed_by = $2, confirmed_at = $3
             WHERE id = $1 AND state = 'READY'`,
            [updateId, actorId, at],
          );
        },
      });
    });
  }
}
