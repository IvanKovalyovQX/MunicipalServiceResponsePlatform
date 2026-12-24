import type pg from 'pg';
import type { CityFeatures } from './domain/features.ts';

const BATCH = 2_000;
const STOP_RADIUS_METRES = 12;

async function loadRaw(db: pg.ClientBase, { districts, objects }: CityFeatures): Promise<void> {
  await db.query(`
    CREATE TEMP TABLE raw_district (name jsonb, shape geometry) ON COMMIT DROP;
    CREATE TEMP TABLE raw_object (
      type text, osm_type text, osm_id bigint, address text, road_width float8, shape geometry
    ) ON COMMIT DROP;`);
  await db.query(
    `INSERT INTO raw_district
     SELECT name, ST_SetSRID(ST_GeomFromGeoJSON(shape), 4326)
     FROM jsonb_to_recordset($1::jsonb) AS r (name jsonb, shape jsonb)`,
    [JSON.stringify(districts)],
  );
  for (let i = 0; i < objects.length; i += BATCH) {
    await db.query(
      `INSERT INTO raw_object
       SELECT type, "osmType", "osmId", address, "roadWidth", ST_SetSRID(ST_GeomFromGeoJSON(shape), 4326)
       FROM jsonb_to_recordset($1::jsonb) AS r (
         type text, "osmType" text, "osmId" bigint, address text, "roadWidth" float8, shape jsonb)`,
      [JSON.stringify(objects.slice(i, i + BATCH))],
    );
  }
}

const POLYGONS = (geometry: string) =>
  `ST_Multi(ST_CollectionExtract(ST_MakeValid(${geometry}), 3))`;

/** Replaces the city's rows in the staging area. Live tables are not touched. */
export async function stageCity(
  db: pg.ClientBase,
  cityId: string,
  features: CityFeatures,
): Promise<void> {
  await loadRaw(db, features);
  await db.query('DELETE FROM osm_import.district WHERE city_id = $1', [cityId]);
  await db.query('DELETE FROM osm_import.object WHERE city_id = $1', [cityId]);

  // A boundary edited by an admin wins over the OSM one.
  await db.query(
    `INSERT INTO osm_import.district (city_id, name, boundary)
     SELECT $1, raw.name, COALESCE(live.boundary, raw.boundary)
     FROM (SELECT name, ${POLYGONS('ST_BuildArea(shape)')} AS boundary FROM raw_district) raw
     LEFT JOIN district live ON live.city_id = $1 AND live.name ->> 'uk' = raw.name ->> 'uk'
       AND live.manually_edited_at IS NOT NULL
     WHERE raw.boundary IS NOT NULL AND NOT ST_IsEmpty(raw.boundary)`,
    [cityId],
  );
  await db.query(
    `INSERT INTO osm_import.object (city_id, type, osm_type, osm_id, address, geometry)
     SELECT $1, type, osm_type, osm_id, address, outline
     FROM (
       SELECT *, CASE
         WHEN GeometryType(shape) = 'POINT'
           THEN ST_Multi(ST_Buffer(shape::geography, ${STOP_RADIUS_METRES})::geometry)
         ELSE ${POLYGONS('ST_BuildArea(shape)')}
       END AS outline
       FROM raw_object WHERE type <> 'STREET_SEGMENT'
     ) o
     WHERE outline IS NOT NULL AND NOT ST_IsEmpty(outline)`,
    [cityId],
  );
  await db.query('ANALYZE osm_import.object');
  await db.query(
    `INSERT INTO osm_import.object (city_id, type, osm_type, osm_id, address, geometry)
     SELECT $1, 'STREET_SEGMENT', osm_type, osm_id, address, outline
     FROM (
       SELECT s.*, ${POLYGONS('COALESCE(ST_Difference(s.road, b.outline), s.road)')} AS outline
       FROM (
         SELECT *, ST_Buffer(shape::geography, road_width / 2, 'endcap=flat join=round')::geometry AS road
         FROM raw_object WHERE type = 'STREET_SEGMENT'
       ) s
       CROSS JOIN LATERAL (
         SELECT ST_Union(geometry) AS outline FROM osm_import.object
         WHERE city_id = $1 AND type = 'BUILDING' AND ST_Intersects(geometry, s.road)
       ) b
     ) o
     WHERE NOT ST_IsEmpty(outline)`,
    [cityId],
  );
  await db.query('ANALYZE osm_import.object');
  await db.query(
    `UPDATE osm_import.object o SET district_name = best.name
     FROM (
       SELECT DISTINCT ON (o.id) o.id, d.name ->> 'uk' AS name
       FROM osm_import.object o
       JOIN osm_import.district d ON d.city_id = o.city_id AND ST_Intersects(d.boundary, o.geometry)
       WHERE o.city_id = $1
       ORDER BY o.id, CASE WHEN ST_Covers(d.boundary, o.geometry) THEN ST_Area(o.geometry)
         ELSE ST_Area(ST_Intersection(d.boundary, o.geometry)) END DESC, d.name ->> 'uk'
     ) best
     WHERE best.id = o.id`,
    [cityId],
  );
}
