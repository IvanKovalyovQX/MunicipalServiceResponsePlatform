import type pg from 'pg';

const MIN_OVERLAP = 0.5;

/**
 * Finds the live district of every staged one, before anything else is joined: by OSM ID, then by
 * name, then by boundary. Everything later uses the ID found here, because a name can change, and
 * units of staff are derived from the ID.
 */
export async function matchDistricts(db: pg.ClientBase, cityId: string): Promise<void> {
  for (const same of ['live.osm_id = s.osm_id', `live.name ->> 'uk' = s.name ->> 'uk'`]) {
    await db.query(
      `UPDATE osm_import.district s SET district_id = found.id
       FROM (
         SELECT DISTINCT ON (s.osm_id) s.osm_id, live.id
         FROM osm_import.district s JOIN district live ON live.city_id = s.city_id AND ${same}
         WHERE s.city_id = $1 AND s.district_id IS NULL AND NOT EXISTS (
           SELECT 1 FROM osm_import.district m WHERE m.city_id = $1 AND m.district_id = live.id)
         ORDER BY s.osm_id, live.status, live.id
       ) found
       WHERE s.city_id = $1 AND s.osm_id = found.osm_id`,
      [cityId],
    );
  }
  await db.query(
    `WITH candidate AS (
       SELECT s.osm_id, live.id, shared / (ST_Area(s.boundary) + ST_Area(live.boundary) - shared) AS overlap
       FROM osm_import.district s
       JOIN district live ON live.city_id = s.city_id AND live.status = 'ACTIVE'
         AND ST_Intersects(live.boundary, s.boundary)
       CROSS JOIN LATERAL (SELECT ST_Area(ST_Intersection(live.boundary, s.boundary)) AS shared) i
       WHERE s.city_id = $1 AND s.district_id IS NULL AND NOT EXISTS (
         SELECT 1 FROM osm_import.district m WHERE m.city_id = $1 AND m.district_id = live.id)
     ), ranked AS (
       SELECT *, row_number() OVER (PARTITION BY osm_id ORDER BY overlap DESC, id) AS staged_rank,
         row_number() OVER (PARTITION BY id ORDER BY overlap DESC, osm_id) AS live_rank
       FROM candidate WHERE overlap >= ${MIN_OVERLAP}
     )
     UPDATE osm_import.district s SET district_id = r.id
     FROM ranked r WHERE s.city_id = $1 AND s.osm_id = r.osm_id AND staged_rank = 1 AND live_rank = 1`,
    [cityId],
  );
  await db.query(
    `UPDATE osm_import.district SET district_id = gen_random_uuid()
     WHERE city_id = $1 AND district_id IS NULL`,
    [cityId],
  );
  // What an admin edited wins over OSM.
  await db.query(
    `UPDATE osm_import.district s SET name = live.name, boundary = live.boundary
     FROM district live
     WHERE s.city_id = $1 AND live.id = s.district_id AND live.manually_edited_at IS NOT NULL`,
    [cityId],
  );
}
