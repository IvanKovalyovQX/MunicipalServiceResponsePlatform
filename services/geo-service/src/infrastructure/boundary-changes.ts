import type pg from 'pg';
import type { BoundaryChangesStore } from '../application/boundary-changes.ts';
import {
  MAX_LISTED,
  type ChangedObject,
  type ChangeGroup,
  type CountedChanges,
  type DistrictBuildings,
} from '../domain/boundary-changes.ts';
import type { BoundaryFacts } from '../domain/boundary-draft.ts';
import type { LocalizedText } from '../domain/map.ts';
import { assignedDistricts, isKept } from './district-assignment.ts';
import { find, inLimits, shapes, withoutCompiling } from './postgres-boundary-store.ts';
import { titleOf } from './postgres-object-catalog.ts';

/** C-2. With one second to get the connection an answer fits into the 5 seconds of the gateway. */
export const CHANGES_LIMITS = { lockMs: 2_000, statementMs: 3_000, transactionMs: 3_500 } as const;

/**
 * The objects of city `$1` whose district the saved draft changes: `object_id`, `from_id` and
 * `to_id`, which is null for none. A publication writes what this says, so the preview cannot
 * differ from it. Only objects at the places that the draft changed are looked at: the shares of
 * all others stay. Publishing marks a drafted district as edited, so it counts as kept here.
 */
export const DRAFT_CHANGES = `(
  WITH shown AS MATERIALIZED (
    SELECT d.id, d.boundary AS published, o.boundary AS drafted,
      COALESCE(o.boundary, d.boundary) AS outline,
      (o.district_id IS NOT NULL OR (${isKept('d')})) AS kept
    FROM district d
    LEFT JOIN boundary_draft_district o ON o.city_id = d.city_id AND o.district_id = d.id
    WHERE d.city_id = $1 AND d.status = 'ACTIVE'
  ), changed AS MATERIALIZED (
    SELECT ST_Subdivide(part.geom, 64) AS shape
    FROM shown CROSS JOIN LATERAL
      ST_Dump(ST_CollectionExtract(ST_SymDifference(published, drafted), 3)) part
    WHERE drafted IS NOT NULL
  ), object AS MATERIALIZED (
    SELECT g.id, g.geometry AS shape, g.district_id AS present FROM geo_object g
    WHERE g.id IN (
      SELECT near.id FROM changed c JOIN geo_object near ON ST_Intersects(c.shape, near.geometry)
      WHERE near.city_id = $1 AND near.status = 'ACTIVE' AND near.manually_edited_at IS NULL)
  )
  SELECT object.id AS object_id, object.present AS from_id, best.district_id AS to_id
  FROM object LEFT JOIN (${assignedDistricts('object', 'shown')}) best ON best.id = object.id
  WHERE best.district_id IS DISTINCT FROM object.present)`;

const list = (rows: string) => `(SELECT COALESCE(json_agg(r), '[]') FROM (${rows}) r)`;
const ofType = (type: string) => `(count(*) FILTER (WHERE type = '${type}'))::int`;

/** Both read `change`, the changes with the `type` of the object, before any of them is written. */
export const GROUPS = list(`SELECT from_id AS "fromDistrictId", to_id AS "toDistrictId",
      ${ofType('BUILDING')} AS buildings, ${ofType('STREET_SEGMENT')} AS "streetSegments",
      ${ofType('AREA')} AS areas
    FROM change GROUP BY from_id, to_id ORDER BY from_id, to_id`);
export const BUILDINGS = list(`SELECT lost.id AS "districtId", lost.now,
      lost.now - (SELECT count(*)::int FROM change WHERE type = 'BUILDING' AND from_id = lost.id)
        + (SELECT count(*)::int FROM change WHERE type = 'BUILDING' AND to_id = lost.id) AS after
    FROM (
      SELECT district_id AS id, count(*)::int AS now FROM geo_object
      WHERE status = 'ACTIVE' AND type = 'BUILDING'
        AND district_id IN (SELECT from_id FROM change WHERE type = 'BUILDING')
      GROUP BY district_id
    ) lost ORDER BY lost.id`);

const COUNT = `WITH change AS MATERIALIZED (
    SELECT c.*, g.type, g.sort_key FROM ${DRAFT_CHANGES} c JOIN geo_object g ON g.id = c.object_id
  ), placed AS (
    SELECT *, row_number() OVER (
      PARTITION BY to_id IS NULL ORDER BY sort_key, object_id) AS place FROM change
  )
  SELECT ${GROUPS} AS groups,
  ${list(`SELECT g.id AS "objectId", g.type, g.title, g.detail, g.address,
      p.from_id AS "fromDistrictId", p.to_id AS "toDistrictId",
      ARRAY[ST_XMin(g.geometry), ST_YMin(g.geometry), ST_XMax(g.geometry), ST_YMax(g.geometry)] AS bbox
    FROM placed p JOIN geo_object g ON g.id = p.object_id
    WHERE p.place <= $2 ORDER BY p.place, p.object_id`)} AS items,
  ARRAY(SELECT object_id FROM change WHERE to_id IS NOT NULL)::text[] AS "movedIds",
  ${BUILDINGS} AS buildings`;

type ItemRow = Omit<ChangedObject, 'title'> & {
  title: LocalizedText | null;
  address: string | null;
};
interface Row {
  groups: ChangeGroup[];
  items: ItemRow[];
  movedIds: string[];
  buildings: DistrictBuildings[];
}

/** It locks nothing and writes nothing. Its pool is its own, so that others need not wait for it. */
export class PostgresBoundaryChanges implements BoundaryChangesStore {
  constructor(private readonly pool: pg.Pool) {}

  count(
    cityId: string,
    check: (facts: BoundaryFacts) => void,
  ): ReturnType<BoundaryChangesStore['count']> {
    return inLimits(
      this.pool,
      async (client) => {
        await withoutCompiling(client);
        const facts = await find(client, cityId);
        if (!facts) return null;
        check(facts);
        const [row] = await shapes<Row>(client, COUNT, [cityId, MAX_LISTED]);
        const { items, ...counted } = row!;
        const changes: CountedChanges = {
          ...counted,
          items: items.map(({ address, ...it }) => ({
            ...it,
            title: titleOf({ title: it.title, address, type: it.type }),
          })),
        };
        return { facts, changes };
      },
      // Both statements see the same moment.
      { begin: 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY', limits: CHANGES_LIMITS },
    );
  }
}
