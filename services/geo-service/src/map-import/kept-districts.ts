import type pg from 'pg';
import type { KeptBorder } from './domain/city.ts';
import type { KeptFacts } from '../domain/map-report.ts';
import { isEdited, isKept } from '../infrastructure/district-assignment.ts';
import { UpdateFailure } from './source-check.ts';

/** The borders to ask for buildings in, as a value of a query that names the city. */
export const keptBordersOf = (cityId: string, isPanelUpdate = false) =>
  `(SELECT COALESCE(jsonb_agg(jsonb_build_object('districtId', k.id, 'name', k.name,
       'rings', (
       SELECT jsonb_agg(ST_AsGeoJSON(ST_ExteriorRing(part.geom), 7)::jsonb -> 'coordinates')
       FROM ST_Dump(k.boundary) part)) ORDER BY k.id), '[]')
     FROM district k WHERE k.city_id = ${cityId} AND ${isKept('k', isPanelUpdate)})`;

export async function readKeptBorders(
  db: pg.ClientBase,
  cityId: string,
): Promise<readonly KeptBorder[]> {
  const { rows } = await db.query<{ borders: KeptBorder[] }>(
    `SELECT ${keptBordersOf('$1')} AS borders`,
    [cityId],
  );
  return rows[0]?.borders ?? [];
}

/** What OSM has for each kept district, by its ID. */
export type KeptDistricts = ReadonlyMap<string, KeptFacts>;

/**
 * Run when every staged district has its ID. Kept districts take their place in the staged data
 * with their own name and border, also those that OSM does not have any more.
 */
export async function keepDistricts(
  db: pg.ClientBase,
  cityId: string,
  isPanelUpdate: boolean,
): Promise<KeptDistricts> {
  const isKeptNow = isKept('live', isPanelUpdate);
  // Before the next statement writes over it.
  const { rows: found } = await db.query<{
    id: string;
    otherName: KeptFacts['otherName'] | null;
    otherBoundary: boolean;
  }>(
    `SELECT live.id, CASE WHEN s.name <> live.name THEN s.name END AS "otherName",
       NOT ST_Equals(s.boundary, live.boundary) AS "otherBoundary"
     FROM osm_import.district s JOIN district live ON live.id = s.district_id
     WHERE s.city_id = $1 AND ${isKeptNow}`,
    [cityId],
  );
  await db.query(
    `UPDATE osm_import.district s SET name = live.name, boundary = live.boundary
     FROM district live
     WHERE s.city_id = $1 AND live.id = s.district_id AND ${isEdited('live', isPanelUpdate)}`,
    [cityId],
  );
  // Without any district of OSM the data is useless, and kept ones must not hide that.
  const { rows: gone } = await db.query<{ id: string }>(
    `INSERT INTO osm_import.district (city_id, osm_id, district_id, name, boundary)
     SELECT live.city_id, live.osm_id, live.id, live.name, live.boundary FROM district live
     WHERE live.city_id = $1 AND ${isKeptNow}
       AND EXISTS (SELECT 1 FROM osm_import.district WHERE city_id = $1)
       AND NOT EXISTS (
         SELECT 1 FROM osm_import.district s WHERE s.city_id = $1 AND s.district_id = live.id)
     RETURNING district_id AS id`,
    [cityId],
  );
  // Names of shown districts differ, so the publication would fail after the report.
  const { rows: taken } = await db.query<{ name: { uk: string; en: string } }>(
    `SELECT live.name FROM district live
     WHERE live.city_id = $1 AND ${isKeptNow} AND EXISTS (
       SELECT 1 FROM osm_import.district s
       WHERE s.city_id = $1 AND s.district_id <> live.id AND s.name ->> 'uk' = live.name ->> 'uk')
     ORDER BY live.name ->> 'uk' COLLATE "C"`,
    [cityId],
  );
  if (taken.length > 0) {
    throw new UpdateFailure(
      'DISTRICT_NAME_TAKEN',
      taken.map(({ name }) => name),
    );
  }
  return new Map([
    ...found.map(({ id, otherName, otherBoundary }): [string, KeptFacts] => [
      id,
      { isGone: false, ...(otherName && { otherName }), otherBoundary },
    ]),
    ...gone.map(({ id }): [string, KeptFacts] => [id, { isGone: true, otherBoundary: false }]),
  ]);
}
