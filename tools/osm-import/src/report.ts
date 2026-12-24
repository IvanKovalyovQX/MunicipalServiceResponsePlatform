import type pg from 'pg';

export interface ImportReport {
  readonly districts: number;
  readonly buildings: number;
  readonly streetSegments: number;
  readonly areas: number;
  readonly buildingsWithoutAddress: number;
  readonly objectsOutsideDistricts: number;
  /** Pairs of buildings that share more than 10% of the smaller one. */
  readonly overlappingBuildings: number;
  /** Pairs of districts that share more than 1000 m². */
  readonly overlappingDistricts: number;
  /** Objects named by a building more than 200 m away. */
  readonly distantLabels: number;
}

export async function buildReport(db: pg.ClientBase, cityId: string): Promise<ImportReport> {
  const { rows } = await db.query<ImportReport>(
    `SELECT
       (SELECT count(*)::int FROM osm_import.district WHERE city_id = $1) AS "districts",
       count(*) FILTER (WHERE type = 'BUILDING')::int AS "buildings",
       count(*) FILTER (WHERE type = 'STREET_SEGMENT')::int AS "streetSegments",
       count(*) FILTER (WHERE type = 'AREA')::int AS "areas",
       count(*) FILTER (WHERE type = 'BUILDING' AND address IS NULL)::int AS "buildingsWithoutAddress",
       count(*) FILTER (WHERE district_id IS NULL)::int AS "objectsOutsideDistricts",
       count(*) FILTER (WHERE title_kind = 'GENERATED' AND near_metres > 200)::int AS "distantLabels",
       (SELECT count(*)::int FROM osm_import.object a JOIN osm_import.object b
          ON b.city_id = $1 AND b.type = 'BUILDING' AND b.id > a.id AND ST_Intersects(a.geometry, b.geometry)
        WHERE a.city_id = $1 AND a.type = 'BUILDING'
          AND ST_Area(ST_Intersection(a.geometry, b.geometry))
            > 0.1 * LEAST(ST_Area(a.geometry), ST_Area(b.geometry))) AS "overlappingBuildings",
       (SELECT count(*)::int FROM osm_import.district a JOIN osm_import.district b
          ON b.city_id = $1 AND a.district_id < b.district_id
        WHERE a.city_id = $1
          AND ST_Area(ST_Intersection(a.boundary, b.boundary)::geography) > 1000) AS "overlappingDistricts"
     FROM osm_import.object WHERE city_id = $1`,
    [cityId],
  );
  return rows[0]!;
}

export interface DistrictChange {
  readonly change: 'NEW' | 'RENAMED' | 'HIDDEN';
  readonly district: string;
  readonly was: string | null;
}

/** Run before publishing. Units of staff depend on districts, so every change needs a look. */
export async function districtChanges(
  db: pg.ClientBase,
  cityId: string,
): Promise<DistrictChange[]> {
  const { rows } = await db.query<DistrictChange>(
    `SELECT CASE WHEN live.id IS NULL THEN 'NEW' WHEN s.district_id IS NULL THEN 'HIDDEN' ELSE 'RENAMED' END AS change,
       COALESCE(s.name, live.name) ->> 'uk' AS district, live.name ->> 'uk' AS was
     FROM (SELECT * FROM osm_import.district WHERE city_id = $1) s
     FULL JOIN (SELECT * FROM district WHERE city_id = $1) live ON live.id = s.district_id
     WHERE live.id IS NULL OR (s.district_id IS NOT NULL AND live.name <> s.name)
       OR (s.district_id IS NULL AND live.status = 'ACTIVE' AND live.manually_edited_at IS NULL)
     ORDER BY 1, 2`,
    [cityId],
  );
  return rows;
}
