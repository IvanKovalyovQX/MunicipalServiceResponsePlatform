import type pg from 'pg';
import type { CityIdentity } from './domain/city.ts';

export interface MergeResult {
  readonly created: number;
  readonly updated: number;
  readonly hidden: number;
}

const MIN_OVERLAP = 0.5;
/** Copied from the staged object as they are. A new column must be added here to be published. */
const COPIED = [
  ...['address', 'title', 'detail', 'title_kind', 'street_key', 'search_vector', 'house_numbers'],
  ...['sort_key', 'repetition'],
];
const columns = (prefix = '') => COPIED.map((name) => prefix + name).join(', ');

/**
 * What publishing does to the objects, with `s` for a staged object and `o` for a live one. The
 * report of an update counts with the same texts, so it says what publishing will do.
 */
export const WILL_UPDATE = `s.city_id = $1 AND o.id = s.object_id AND s.district_id IS NOT NULL
       AND o.manually_edited_at IS NULL
       AND (o.district_id, o.geometry::bytea, o.status, ${columns('o.')})
         IS DISTINCT FROM (s.district_id, s.geometry::bytea, 'ACTIVE', ${columns('s.')})`;
export const WILL_HIDE = `o.city_id = $1 AND o.status = 'ACTIVE' AND o.manually_edited_at IS NULL
       AND NOT EXISTS (
         SELECT 1 FROM osm_import.object s
         WHERE s.city_id = $1 AND s.object_id = o.id AND s.district_id IS NOT NULL)`;
export const WILL_CREATE = `city_id = $1 AND object_id IS NULL AND district_id IS NOT NULL`;

/** Keeps IDs stable: first by OSM ID, then by outline overlap. */
export async function matchObjects(db: pg.ClientBase, cityId: string): Promise<void> {
  // One street way yields several segments, so its OSM ID does not identify a segment.
  await db.query(
    `UPDATE osm_import.object s SET object_id = o.id
     FROM geo_object o JOIN geo_object_source src ON src.object_id = o.id
     WHERE s.city_id = $1 AND o.city_id = $1 AND o.type = s.type AND s.type <> 'STREET_SEGMENT'
       AND src.osm_type = s.osm_type AND src.osm_id = s.osm_id`,
    [cityId],
  );
  // A pair matches when each is the other's best overlap. Matched pairs are then excluded, and the
  // rest are compared again, so an object that lost to a better pair can still find its own.
  let matched: number | null;
  do {
    ({ rowCount: matched } = await db.query(
      `WITH candidate AS (
       SELECT s.id AS staged_id, o.id AS object_id,
         shared / NULLIF(ST_Area(s.geometry) + ST_Area(o.geometry) - shared, 0) AS overlap,
         src.osm_type = s.osm_type AND src.osm_id = s.osm_id AS same_source
       FROM osm_import.object s
       JOIN geo_object o ON o.city_id = $1 AND o.type = s.type AND ST_Intersects(o.geometry, s.geometry)
       JOIN geo_object_source src ON src.object_id = o.id
       CROSS JOIN LATERAL (SELECT ST_Area(ST_Intersection(o.geometry, s.geometry)) AS shared) i
       WHERE s.city_id = $1 AND s.object_id IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM osm_import.object m WHERE m.city_id = $1 AND m.object_id = o.id)
     ), ranked AS (
       SELECT *,
         row_number() OVER (PARTITION BY staged_id ORDER BY overlap DESC, same_source DESC, object_id) AS staged_rank,
         row_number() OVER (PARTITION BY object_id ORDER BY overlap DESC, same_source DESC, staged_id) AS object_rank
       FROM candidate WHERE overlap >= ${MIN_OVERLAP}
     )
     UPDATE osm_import.object s SET object_id = r.object_id
     FROM ranked r WHERE r.staged_id = s.id AND r.staged_rank = 1 AND r.object_rank = 1`,
      [cityId],
    ));
  } while (matched);
}

/** Districts get their IDs in `matchDistricts`. Here they get their data. */
async function mergeDistricts(db: pg.ClientBase, cityId: string): Promise<void> {
  // A name is unique among active districts, so names are freed first: two districts may swap them.
  await db.query(
    `UPDATE district d SET status = 'HIDDEN', version = d.version + 1
     WHERE d.city_id = $1 AND d.status = 'ACTIVE' AND d.manually_edited_at IS NULL
       AND NOT EXISTS (
         SELECT 1 FROM osm_import.district s
         WHERE s.city_id = $1 AND s.district_id = d.id AND s.name ->> 'uk' = d.name ->> 'uk')`,
    [cityId],
  );
  await db.query(
    `INSERT INTO district AS d (id, city_id, osm_id, name, boundary, status)
     SELECT district_id, city_id, osm_id, name, boundary, 'ACTIVE'
     FROM osm_import.district WHERE city_id = $1
     ON CONFLICT (id) DO UPDATE
       SET osm_id = excluded.osm_id, name = excluded.name, boundary = excluded.boundary,
         status = 'ACTIVE', version = d.version + 1
       WHERE d.manually_edited_at IS NULL
         AND (d.osm_id IS DISTINCT FROM excluded.osm_id OR d.name <> excluded.name
           OR d.status <> 'ACTIVE' OR NOT ST_Equals(d.boundary, excluded.boundary))`,
    [cityId],
  );
}

/**
 * Merges staged data into the live tables. Rows edited by an admin are never changed, and objects
 * missing from OSM are hidden, not deleted, because complaints refer to them.
 */
export async function mergeCity(
  db: pg.ClientBase,
  city: CityIdentity,
  now: Date,
): Promise<MergeResult> {
  await db.query('UPDATE osm_import.object SET object_id = NULL WHERE city_id = $1', [city.id]);
  await matchObjects(db, city.id);
  // Without fresh statistics the planner expects no matches and compares every pair of rows.
  await db.query('ANALYZE osm_import.object');

  await db.query(
    `INSERT INTO city (id, name, timezone, boundary, status)
     SELECT $1, $2, $3, ST_Multi(ST_Union(boundary)), 'ACTIVE' FROM osm_import.district WHERE city_id = $1
     ON CONFLICT (id) DO UPDATE SET boundary = excluded.boundary`,
    [city.id, city.name, city.timezone],
  );
  await mergeDistricts(db, city.id);

  const updated = await db.query(
    `UPDATE geo_object o
     SET (district_id, geometry, status, ${columns()}) =
       (s.district_id, s.geometry, 'ACTIVE', ${columns('s.')})
     FROM osm_import.object s
     WHERE ${WILL_UPDATE}`,
    [city.id],
  );
  const hidden = await db.query(
    `UPDATE geo_object o SET status = 'HIDDEN'
     WHERE ${WILL_HIDE}`,
    [city.id],
  );
  const created = await db.query<{ id: string }>(
    `WITH fresh AS (
       UPDATE osm_import.object SET object_id = gen_random_uuid()
       WHERE ${WILL_CREATE}
       RETURNING object_id, city_id, district_id, type, geometry, ${columns()}
     )
     INSERT INTO geo_object (id, city_id, district_id, type, geometry, status, ${columns()})
     SELECT object_id, city_id, district_id, type, geometry, 'ACTIVE', ${columns()} FROM fresh`,
    [city.id],
  );
  await db.query(
    `INSERT INTO geo_object_source (object_id, osm_type, osm_id, imported_at)
     SELECT object_id, osm_type, osm_id, $2 FROM osm_import.object
     WHERE city_id = $1 AND object_id IS NOT NULL AND district_id IS NOT NULL
     ON CONFLICT (object_id) DO UPDATE
       SET osm_type = excluded.osm_type, osm_id = excluded.osm_id, imported_at = excluded.imported_at`,
    [city.id, now],
  );
  return {
    created: created.rowCount ?? 0,
    updated: updated.rowCount ?? 0,
    hidden: hidden.rowCount ?? 0,
  };
}
