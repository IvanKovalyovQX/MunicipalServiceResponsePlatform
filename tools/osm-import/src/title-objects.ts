import type pg from 'pg';
import { titleObjects, type StagedObject } from './domain/titles.ts';

const BATCH = 2_000;
/** More candidates than one, because buildings at the same distance are ordered by address. */
const CANDIDATES = 8;

/**
 * Finds the nearest building with an address for everything that needs one. Distances are measured
 * in a metric projection: in degrees, the nearest building to the east would look too far away.
 */
async function findNearest(db: pg.ClientBase, cityId: string): Promise<Map<string, string>> {
  const { rows: zones } = await db.query<{ srid: number }>(
    `SELECT CASE WHEN ST_Y(c) < 0 THEN 32700 ELSE 32600 END + floor((ST_X(c) + 180) / 6)::int + 1 AS srid
     FROM (SELECT ST_Centroid(ST_Extent(anchor)::geometry) AS c FROM osm_import.object WHERE city_id = $1) e`,
    [cityId],
  );
  const srid = zones[0]!.srid;
  await db.query('DROP TABLE IF EXISTS pg_temp.addressed');
  await db.query(
    `CREATE TEMP TABLE addressed (id bigint, address text, shape geometry) ON COMMIT DROP`,
  );
  await db.query(
    `INSERT INTO addressed SELECT id, address, ST_Transform(geometry, $2::int) FROM osm_import.object
     WHERE city_id = $1 AND type = 'BUILDING' AND address IS NOT NULL AND district_id IS NOT NULL`,
    [cityId, srid],
  );
  await db.query('CREATE INDEX ON addressed USING gist (shape)');
  await db.query('ANALYZE addressed');
  const { rows } = await db.query<{ id: string; nearId: string }>(
    `UPDATE osm_import.object o SET near_metres = n.metres
     FROM (
       SELECT target.id, best.id AS near_id, best.metres
       FROM (
         SELECT id, ST_Transform(CASE type WHEN 'STREET_SEGMENT' THEN anchor ELSE geometry END, $2::int) AS shape
         FROM osm_import.object
         WHERE city_id = $1 AND district_id IS NOT NULL AND (type = 'STREET_SEGMENT' OR address IS NULL)
       ) target
       CROSS JOIN LATERAL (
         SELECT * FROM (
           SELECT a.id, a.address, a.shape <-> target.shape AS metres
           FROM addressed a ORDER BY a.shape <-> target.shape LIMIT ${CANDIDATES}
         ) candidate
         ORDER BY round(metres::numeric, 2), address COLLATE "C", id LIMIT 1
       ) best
     ) n
     WHERE n.id = o.id
     RETURNING o.id, n.near_id AS "nearId"`,
    [cityId, srid],
  );
  return new Map(rows.map(({ id, nearId }) => [id, nearId]));
}

/** Writes titles and search data to the staged objects of a city. */
export async function titleCity(db: pg.ClientBase, cityId: string): Promise<void> {
  const nearest = await findNearest(db, cityId);
  // The order makes equal inputs give equal titles, whatever order OSM returned.
  const { rows } = await db.query<Omit<StagedObject, 'nearId'>>(
    `SELECT id, type, osm_id AS "osmId", district_id AS "districtId", address, street,
       house_number AS "houseNumber", name_en AS "nameEn", old_names AS "oldNames", crossings,
       ST_X(anchor) AS lon, ST_Y(anchor) AS lat
     FROM osm_import.object WHERE city_id = $1 AND district_id IS NOT NULL
     ORDER BY osm_type, osm_id, ST_X(anchor), ST_Y(anchor), id`,
    [cityId],
  );
  const titles = titleObjects(rows.map((row) => ({ ...row, nearId: nearest.get(row.id) ?? null })));
  for (let i = 0; i < titles.length; i += BATCH) {
    await db.query(
      `UPDATE osm_import.object o
       SET title = t.title, detail = t.detail, title_kind = t."titleKind", street_key = t."streetKey",
         search_vector = array_to_tsvector(ARRAY(SELECT jsonb_array_elements_text(t.terms))),
         house_numbers = ARRAY(SELECT jsonb_array_elements_text(t."houseNumbers")),
         sort_key = t."sortKey", repetition = t.repetition
       FROM jsonb_to_recordset($1::jsonb) AS t (
         id bigint, title jsonb, detail jsonb, "titleKind" text, "streetKey" text, terms jsonb,
         "houseNumbers" jsonb, "sortKey" text, repetition int)
       WHERE o.id = t.id`,
      [JSON.stringify(titles.slice(i, i + BATCH))],
    );
  }
}
