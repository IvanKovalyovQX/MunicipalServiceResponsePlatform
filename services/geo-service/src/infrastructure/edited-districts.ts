import type pg from 'pg';
import type { EditedDistrict } from '../application/boundary-draft.ts';
import { isEdited, isWaiting } from './district-assignment.ts';

export const NEIGHBOUR_METRES = 100;
/** Borders that were changed together can already have a gap between them, hence the distance. */
const EDITED = `SELECT d.id AS "districtId", d.version,
    d.osm_id IS NOT NULL AND c.osm_relation_id IS NOT NULL AS "canFollow",
    ARRAY(SELECT n.id::text FROM district n
      WHERE n.city_id = d.city_id AND n.id <> d.id AND n.status = 'ACTIVE'
        AND ${isEdited('n')} AND NOT ${isWaiting('n')}
        AND ST_DWithin(n.boundary::geography, d.boundary::geography, ${NEIGHBOUR_METRES})
      ORDER BY n.id) AS "neighbourIds",
    CASE WHEN ${isWaiting('d')} THEN d.follow_requested_at END AS "followRequestedAt",
    (SELECT json_build_object('dataDate', u.report -> 'dataDate')
      FROM osm_import.map_update u
      WHERE u.city_id = d.city_id AND jsonb_path_exists(u.report::jsonb,
        '$.districts[*] ? (@.edited.isGone == true && @.name.uk == $name)',
        jsonb_build_object('name', d.name -> 'uk'))) AS "osmGone"
  FROM district d JOIN city c ON c.id = d.city_id
  WHERE d.city_id = $1 AND d.status = 'ACTIVE' AND ${isEdited('d')} ORDER BY d.id`;

export async function findEdited(
  client: pg.ClientBase,
  cityId: string,
): Promise<readonly EditedDistrict[]> {
  return (await client.query<EditedDistrict>(EDITED, [cityId])).rows;
}
