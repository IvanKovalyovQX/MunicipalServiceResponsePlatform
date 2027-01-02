import type pg from 'pg';
import type { CityFeatures } from './domain/features.ts';
import { isKept, type KeptDistricts } from './kept-districts.ts';
import { matchDistricts } from './match-districts.ts';
import { matchObjects } from './publish.ts';
import { titleCity } from './title-objects.ts';

const BATCH = 2_000;
const STOP_RADIUS_METRES = 12;

async function loadRaw(db: pg.ClientBase, { districts, objects }: CityFeatures): Promise<void> {
  await db.query(`
    CREATE TEMP TABLE raw_district (osm_id bigint, name jsonb, shape geometry) ON COMMIT DROP;
    CREATE TEMP TABLE raw_object (
      type text, osm_type text, osm_id bigint, address text, road_width float8, shape geometry,
      street text, house_number text, name_en text, old_names text[], crossings jsonb
    ) ON COMMIT DROP;`);
  await db.query(
    `INSERT INTO raw_district
     SELECT "osmId", name, ST_SetSRID(ST_GeomFromGeoJSON(shape), 4326)
     FROM jsonb_to_recordset($1::jsonb) AS r ("osmId" bigint, name jsonb, shape jsonb)`,
    [JSON.stringify(districts)],
  );
  for (let i = 0; i < objects.length; i += BATCH) {
    await db.query(
      `INSERT INTO raw_object
       SELECT type, "osmType", "osmId", address, "roadWidth", ST_SetSRID(ST_GeomFromGeoJSON(shape), 4326),
         street, "houseNumber", "nameEn", ARRAY(SELECT jsonb_array_elements_text("oldNames")), crossings
       FROM jsonb_to_recordset($1::jsonb) AS r (
         type text, "osmType" text, "osmId" bigint, address text, "roadWidth" float8, shape jsonb,
         street text, "houseNumber" text, "nameEn" text, "oldNames" jsonb, crossings jsonb)`,
      [JSON.stringify(objects.slice(i, i + BATCH))],
    );
  }
}

const POLYGONS = (geometry: string) =>
  `ST_Multi(ST_CollectionExtract(ST_MakeValid(${geometry}), 3))`;

/**
 * Replaces the city's rows in the staging area, each with the live row that it is. Live tables are
 * not touched. Returns what OSM has for the districts that an admin edited.
 */
export async function stageCity(
  db: pg.ClientBase,
  cityId: string,
  features: CityFeatures,
  /** The update from the panel that the rows belong to. */
  updateId?: string,
): Promise<KeptDistricts> {
  await loadRaw(db, features);
  await db.query('DELETE FROM osm_import.district WHERE city_id = $1', [cityId]);
  await db.query('DELETE FROM osm_import.object WHERE city_id = $1', [cityId]);

  await db.query(
    `INSERT INTO osm_import.district (city_id, osm_id, name, boundary)
     SELECT $1, osm_id, name, boundary
     FROM (SELECT osm_id, name, ${POLYGONS('ST_BuildArea(shape)')} AS boundary FROM raw_district) raw
     WHERE boundary IS NOT NULL AND NOT ST_IsEmpty(boundary)`,
    [cityId],
  );
  const kept = await matchDistricts(db, cityId);
  await db.query(
    `INSERT INTO osm_import.object
       (city_id, type, osm_type, osm_id, address, geometry, street, house_number, name_en, old_names, anchor)
     SELECT $1, type, osm_type, osm_id, address, outline, street, house_number, name_en, old_names,
       ST_Centroid(outline)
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
    `INSERT INTO osm_import.object
       (city_id, type, osm_type, osm_id, address, geometry, name_en, old_names, crossings, anchor)
     SELECT $1, 'STREET_SEGMENT', osm_type, osm_id, address, outline, name_en, old_names, crossings,
       ST_LineInterpolatePoint(ST_GeometryN(shape, 1), 0.5)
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
  if (updateId !== undefined) {
    for (const table of ['district', 'object']) {
      await db.query(`UPDATE osm_import.${table} SET update_id = $2 WHERE city_id = $1`, [
        ...[cityId, updateId],
      ]);
    }
  }
  // Before the districts, because an object that lies wholly in two districts stays where it is.
  await matchObjects(db, cityId);
  await db.query(
    `UPDATE osm_import.object o SET district_id = best.district_id
     FROM (
       SELECT DISTINCT ON (o.id) o.id, d.district_id
       FROM osm_import.object o
       JOIN osm_import.district d ON d.city_id = o.city_id AND ST_Intersects(d.boundary, o.geometry)
       LEFT JOIN geo_object live ON live.id = o.object_id
       LEFT JOIN district k ON k.id = d.district_id AND ${isKept('k')}
       WHERE o.city_id = $1
       ORDER BY o.id, CASE WHEN ST_Covers(d.boundary, o.geometry) THEN ST_Area(o.geometry)
         ELSE ST_Area(ST_Intersection(d.boundary, o.geometry)) END DESC,
         (live.district_id IS NOT DISTINCT FROM d.district_id) DESC, (k.id IS NOT NULL) DESC, d.district_id
     ) best
     WHERE best.id = o.id`,
    [cityId],
  );
  await titleCity(db, cityId);
  return kept;
}
