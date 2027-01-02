import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import type {
  DistrictFollowStore,
  FollowChange,
  Following,
} from '../application/district-following.ts';
import type { FollowFacts } from '../domain/district-follow.ts';
import { answered } from './admin-database.ts';
import { inLimits, lockCity } from './postgres-boundary-store.ts';
import { deadJobs, findMapUpdate, lockMapUpdates } from './postgres-map-update-store.ts';

const FIND = `SELECT d.id AS "districtId", d.name, d.version, d.osm_id::float8 AS "osmId",
    d.manually_edited_at AS "editedAt", d.follow_requested_at AS "requestedAt",
    EXISTS (SELECT 1 FROM boundary_draft_district o
      WHERE o.city_id = d.city_id AND o.district_id = d.id) AS "isInDraft"
  FROM district d WHERE d.city_id = $1 AND d.id = $2 AND d.status = 'ACTIVE' FOR UPDATE OF d`;

export class PostgresDistrictFollowing implements DistrictFollowStore {
  constructor(private readonly pool: pg.Pool) {}

  read = (cityId: string) => answered(findMapUpdate(this.pool, cityId));

  following<T>(
    cityId: string,
    districtId: string,
    work: (following: Following) => Promise<T>,
  ): Promise<T | null> {
    return inLimits(this.pool, async (client) => {
      // First the city, then the jobs, as a change of the city and a publication of borders do.
      const { rowCount } = await client.query(lockCity, [cityId]);
      if (!rowCount) return null;
      await lockMapUpdates(client);
      const found = await findMapUpdate(client, cityId);
      if (!found) return null;
      const { rows } = await client.query<FollowFacts>(FIND, [cityId, districtId]);
      return work({
        ...{ facts: rows[0] ?? null, found, ...deadJobs(client) },
        save: (change) => save(client, cityId, change),
      });
    });
  }
}

async function save(
  client: pg.PoolClient,
  cityId: string,
  { action, before, after, actorId, at }: FollowChange,
): Promise<void> {
  await client.query(
    'UPDATE district SET follow_requested_at = $2, version = version + 1 WHERE id = $1',
    [after.districtId, after.followRequestedAt],
  );
  // No release is made, which would put the report out of date. Without a version it counts as
  // made for another one.
  await client.query(
    `UPDATE osm_import.map_update SET data_version = NULL WHERE city_id = $1 AND state = 'READY'`,
    [cityId],
  );
  await client.query(
    `INSERT INTO geo_audit_log (id, actor_id, city_id, entity_type, entity_id, action,
       old_value, new_value, created_at)
     VALUES ($1, $2, $3, 'CITY', $3, $4, $5, $6, $7)`,
    [randomUUID(), actorId, cityId, action, before, after, at],
  );
}
