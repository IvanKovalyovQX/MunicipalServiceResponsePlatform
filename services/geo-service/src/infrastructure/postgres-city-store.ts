import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import type { CityAdding, CityChange, CityRecord, CityStore } from '../application/city-admin.ts';
import type { ManagedCity, OtherCity } from '../domain/city-change.ts';
import type { PageRequest } from '../domain/page.ts';
import { answered, inTransaction } from './admin-database.ts';
import { findMapUpdate, lockMapUpdates } from './postgres-map-update-store.ts';

const COLUMNS = `id, name, timezone, status = 'ACTIVE' AS enabled, version,
  default_language AS "defaultLanguage", awaits_opening AS "awaitsOpening",
  osm_relation_id::float8 AS "relationId", osm_district_level AS "districtLevel"`;
const HAS_MAP = `EXISTS (SELECT 1 FROM map_release WHERE city_id = city.id) AS "hasMap"`;

type CityRow = Omit<ManagedCity, 'source' | 'hasMap'> & {
  readonly relationId: number | null;
  readonly districtLevel: number | null;
};
const toCity = ({ relationId, districtLevel, ...row }: CityRow, hasMap: boolean): ManagedCity => ({
  ...{ ...row, hasMap },
  ...(relationId !== null && districtLevel !== null && { source: { relationId, districtLevel } }),
});

/** Otherwise two cities could get one name or one source at the same time. */
const lockCities = (client: pg.PoolClient) =>
  client.query(`SELECT pg_advisory_xact_lock(hashtext('city-admin'))`);

export class PostgresCityStore implements CityStore {
  constructor(private readonly pool: pg.Pool) {}

  async list({ afterId, limit }: PageRequest): Promise<ManagedCity[]> {
    const { rows } = await answered(
      this.pool.query<CityRow & { hasMap: boolean }>(
        `SELECT ${COLUMNS}, ${HAS_MAP} FROM city
         WHERE $1::uuid IS NULL OR id > $1 ORDER BY id LIMIT $2`,
        [afterId, limit + 1],
      ),
    );
    return rows.map(({ hasMap, ...row }) => toCity(row, hasMap));
  }

  adding<T>(work: (adding: CityAdding) => Promise<T>): Promise<T> {
    return inTransaction(this.pool, async (client) => {
      await lockCities(client);
      return work({
        others: () => othersOf(client, null),
        add: async ({ id, name, timezone, version, defaultLanguage, source }) => {
          await client.query(
            `INSERT INTO city (id, name, timezone, status, version, default_language,
               awaits_opening, osm_relation_id, osm_district_level)
             VALUES ($1, $2, $3, 'DISABLED', $4, $5, true, $6, $7)`,
            [
              ...[id, name, timezone, version, defaultLanguage],
              ...[source?.relationId, source?.districtLevel],
            ],
          );
        },
        record: (entry) => record(client, entry),
      });
    });
  }

  inCity<T>(cityId: string, work: (change: CityChange) => Promise<T>): Promise<T | null> {
    return inTransaction(this.pool, async (client) => {
      // A running map import holds this row too.
      const { rows } = await client.query<CityRow>(
        `SELECT ${COLUMNS} FROM city WHERE id = $1 FOR UPDATE`,
        [cityId],
      );
      const [row] = rows;
      if (!row) return null;
      // A statement of its own: a publication that held the row has just saved its map.
      const { rows: maps } = await client.query<{ hasMap: boolean }>(
        `SELECT ${HAS_MAP} FROM city WHERE id = $1`,
        [cityId],
      );
      await lockCities(client);
      return work(new PostgresCityChange(client, toCity(row, maps[0]?.hasMap === true)));
    });
  }
}

async function othersOf(client: pg.PoolClient, cityId: string | null): Promise<OtherCity[]> {
  const { rows } = await client.query<OtherCity>(
    `SELECT name, osm_relation_id::float8 AS "relationId" FROM city
     WHERE $1::uuid IS NULL OR id <> $1`,
    [cityId],
  );
  return rows;
}

async function record(
  client: pg.PoolClient,
  { actorId, cityId, action, before, after, at }: CityRecord,
): Promise<void> {
  await client.query(
    `INSERT INTO geo_audit_log (id, actor_id, city_id, entity_type, entity_id, action,
       old_value, new_value, created_at)
     VALUES ($1, $2, $3, 'CITY', $3, $4, $5, $6, $7)`,
    [randomUUID(), actorId, cityId, action, before, after, at],
  );
}

class PostgresCityChange implements CityChange {
  constructor(
    private readonly client: pg.PoolClient,
    readonly known: ManagedCity,
  ) {}

  others = () => othersOf(this.client, this.known.id);
  record = (entry: CityRecord) => record(this.client, entry);

  async mapUpdate() {
    // After the row of the city, in the order of a publication.
    await lockMapUpdates(this.client);
    const found = await findMapUpdate(this.client, this.known.id);
    if (!found) throw new Error('A city that is being changed has gone');
    return found;
  }

  async dropMapUpdate(): Promise<void> {
    await this.client.query('DELETE FROM osm_import.map_update WHERE city_id = $1', [
      this.known.id,
    ]);
  }

  async save(city: ManagedCity): Promise<void> {
    const { id, name, timezone, enabled, version, defaultLanguage, awaitsOpening, source } = city;
    await this.client.query(
      `UPDATE city SET name = $2, timezone = $3, status = $4, version = $5, default_language = $6,
         awaits_opening = $7, osm_relation_id = $8, osm_district_level = $9
       WHERE id = $1`,
      [
        ...[id, name, timezone, enabled ? 'ACTIVE' : 'DISABLED', version, defaultLanguage],
        ...[awaitsOpening, source?.relationId, source?.districtLevel],
      ],
    );
  }
}
