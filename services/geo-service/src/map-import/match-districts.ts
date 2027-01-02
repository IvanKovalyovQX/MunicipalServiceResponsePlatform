import type pg from 'pg';
import { isEdited } from '../infrastructure/district-assignment.ts';
import { keepDistricts, type KeptDistricts } from './kept-districts.ts';

const MIN_OVERLAP = 0.5;

/**
 * Finds the live district of every staged one, before anything else is joined: by OSM ID, then by
 * name, then by boundary. Everything later uses the ID found here, because a name can change, and
 * units of staff are derived from the ID. Returns what OSM has for the districts that an admin edited.
 */
export async function matchDistricts(
  db: pg.ClientBase,
  cityId: string,
  isPanelUpdate: boolean,
): Promise<KeptDistricts> {
  for (const same of ['live.osm_id = s.osm_id', `live.name ->> 'uk' = s.name ->> 'uk'`]) {
    await db.query(
      `UPDATE osm_import.district s SET district_id = found.id
       FROM (
         -- Two staged districts can have one name, and only one of them can be the live one.
         SELECT DISTINCT ON (id) id, osm_id FROM (
         SELECT DISTINCT ON (s.osm_id) s.osm_id, live.id
         FROM osm_import.district s JOIN district live ON live.city_id = s.city_id AND ${same}
         WHERE s.city_id = $1 AND s.district_id IS NULL AND NOT EXISTS (
           SELECT 1 FROM osm_import.district m WHERE m.city_id = $1 AND m.district_id = live.id)
         ORDER BY s.osm_id, live.status, live.id
         ) pair ORDER BY id, osm_id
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
         -- A larger district over the same ground would be replaced by the edited border.
         AND NOT (${isEdited('live', isPanelUpdate)})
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
  return keepDistricts(db, cityId, isPanelUpdate);
}
