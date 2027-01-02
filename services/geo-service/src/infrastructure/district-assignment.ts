/** A shown district whose borders an admin edited. It stays as it is, whatever OSM says. */
export const isKept = (district: string) =>
  `${district}.status = 'ACTIVE' AND ${district}.manually_edited_at IS NOT NULL`;

/**
 * ADM-02, ADM-11: the district of every object, for an import, for the preview of a draft and for
 * its publication. It is the one with the largest share, and one that covers the object counts with
 * all of it. Of equal ones the present district comes first, then a kept one, then the smaller ID.
 * An object that no district touches is not among the rows.
 *
 * `objects` has the columns `id`, `shape` and `present`, `districts` has `id`, `outline` and `kept`.
 */
export const assignedDistricts = (objects: string, districts: string) =>
  `SELECT DISTINCT ON (o.id) o.id, d.id AS district_id
   FROM ${objects} o JOIN ${districts} d ON ST_Intersects(d.outline, o.shape)
   ORDER BY o.id, CASE WHEN ST_Covers(d.outline, o.shape) THEN ST_Area(o.shape)
     ELSE ST_Area(ST_Intersection(d.outline, o.shape)) END DESC,
     (o.present IS NOT DISTINCT FROM d.id) DESC, d.kept DESC, d.id`;
