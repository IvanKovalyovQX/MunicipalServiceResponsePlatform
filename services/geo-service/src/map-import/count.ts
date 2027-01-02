import type pg from 'pg';
import type { EffectBasis } from '../application/map-effects.ts';
import { isEdited, isWaiting } from '../infrastructure/district-assignment.ts';
import { isEmptied } from '../domain/boundary-changes.ts';
import {
  districtMarks,
  isUpToDate,
  REPORT_TYPES,
  type DistrictFigures,
  type DistrictRow,
  type MapReport,
  type ObjectFigures,
  type ReportType,
} from '../domain/map-report.ts';
import type { LocalizedText } from '../domain/map.ts';
import type { KeptDistricts } from './kept-districts.ts';
import { WILL_CREATE, WILL_HIDE, WILL_UPDATE } from './publish.ts';
import { buildReport } from './report.ts';

interface Counted {
  readonly type: ReportType;
  readonly count: number;
}
interface LiveCount extends Counted {
  readonly districtId: string;
  readonly kept: number;
}
interface HiddenCount extends Omit<LiveCount, 'kept'> {
  readonly ids: readonly string[];
}
interface UpdateCount extends Counted {
  readonly returned: number;
  readonly moved: number;
}
interface DistrictCounts extends DistrictRow {
  readonly id: string;
  /** Buildings that the district would have without those that an admin edited. */
  readonly stagedBuildings: number;
}

const sum = (items: readonly number[]) => items.reduce((total, it) => total + it, 0);

/** Every statement only reads. */
async function readCounts(db: pg.ClientBase, cityId: string, isPanelUpdate: boolean) {
  const ask = async <T extends pg.QueryResultRow>(text: string) =>
    (await db.query<T>(text, [cityId])).rows;
  return {
    live: await ask<LiveCount>(
      `SELECT type, district_id AS "districtId", count(*)::int AS count,
         count(*) FILTER (WHERE manually_edited_at IS NOT NULL)::int AS kept
       FROM geo_object WHERE city_id = $1 AND status = 'ACTIVE' GROUP BY 1, 2`,
    ),
    created: await ask<Counted>(
      `SELECT type, count(*)::int AS count FROM osm_import.object WHERE ${WILL_CREATE} GROUP BY 1`,
    ),
    updated: await ask<UpdateCount>(
      `SELECT o.type, count(*)::int AS count,
         count(*) FILTER (WHERE o.status <> 'ACTIVE')::int AS returned,
         count(*) FILTER (WHERE o.district_id <> s.district_id)::int AS moved
       FROM geo_object o, osm_import.object s WHERE ${WILL_UPDATE} GROUP BY 1`,
    ),
    hidden: await ask<HiddenCount>(
      `SELECT o.type, o.district_id AS "districtId", count(*)::int AS count, array_agg(o.id) AS ids
       FROM geo_object o WHERE ${WILL_HIDE} GROUP BY 1, 2`,
    ),
    inside: await ask<{ hasObjects: boolean }>(
      `SELECT EXISTS (SELECT 1 FROM osm_import.object
         WHERE city_id = $1 AND district_id IS NOT NULL) AS "hasObjects"`,
    ),
    districts: await ask<DistrictCounts>(
      `SELECT COALESCE(live.id, s.district_id) AS id,
         CASE WHEN live.id IS NOT NULL THEN jsonb_build_object('name', live.name,
           'isActive', live.status = 'ACTIVE', 'isEdited', ${isEdited('live', isPanelUpdate)},
           'follows', ${isPanelUpdate ? `live.status = 'ACTIVE' AND ${isWaiting('live')}` : 'false'}) END AS live,
         CASE WHEN s.district_id IS NOT NULL THEN jsonb_build_object('name', s.name,
           'isSameOutline', COALESCE(ST_Equals(live.boundary, s.boundary), false)) END AS staged,
         (SELECT count(*)::int FROM osm_import.object b
            LEFT JOIN geo_object o ON o.id = b.object_id
          WHERE b.city_id = $1 AND b.type = 'BUILDING' AND b.district_id = s.district_id
            AND o.manually_edited_at IS NULL) AS "stagedBuildings"
       FROM (SELECT * FROM osm_import.district WHERE city_id = $1) s
       FULL JOIN (SELECT * FROM district WHERE city_id = $1) live ON live.id = s.district_id
       WHERE s.district_id IS NOT NULL OR live.status = 'ACTIVE'
       ORDER BY COALESCE(s.name, live.name) ->> 'uk' COLLATE "C"`,
    ),
  };
}

export interface CountedCity {
  readonly report: MapReport;
  readonly effects: EffectBasis;
  /** Districts that stay, have buildings now and would have none. */
  readonly emptied: readonly LocalizedText[];
  readonly hasDistricts: boolean;
  /** Something of the new data lies in a district. Without it there is no map. */
  readonly hasObjects: boolean;
}

/** What publishing the staged data would do. Run it after `matchObjects`. */
export async function countChanges(
  db: pg.ClientBase,
  cityId: string,
  basis: {
    readonly dataDate: Date | null;
    readonly mapPublishedAt: Date | null;
    readonly sourceName: LocalizedText | null;
    /** Made for an older version, so that the search needs a new release in any case. */
    readonly isMapOutdated: boolean;
    /** What OSM has for the districts that an admin edited. */
    readonly kept?: KeptDistricts;
    /** Districts that wait to follow OSM do so. */
    readonly isPanelUpdate?: boolean;
  },
): Promise<CountedCity> {
  const { live, created, updated, hidden, districts, inside } = await readCounts(
    ...([db, cityId, basis.isPanelUpdate === true] as const),
  );

  const objects = REPORT_TYPES.map((type): ObjectFigures => {
    const of = <T extends Counted>(items: readonly T[]) => items.filter((it) => it.type === type);
    const now = sum(of(live).map(({ count }) => count));
    const added = sum(of(created).map(({ count }) => count));
    const returned = sum(of(updated).map((it) => it.returned));
    const gone = sum(of(hidden).map(({ count }) => count));
    return {
      ...{ type, now, added, returned, hidden: gone },
      changed: sum(of(updated).map(({ count }) => count)) - returned,
      after: now + added + returned - gone,
      keptAsEdited: sum(of(live).map(({ kept }) => kept)),
    };
  });

  const countIn =
    (items: readonly (Counted & { districtId: string })[], id: string) => (type: ReportType) =>
      sum(items.filter((it) => it.districtId === id && it.type === type).map((it) => it.count));
  const figures = districts.map((row): DistrictFigures => {
    const marks = districtMarks(row);
    const name = (row.staged ?? row.live)!.name;
    const edited = row.live?.isActive && row.live.isEdited && basis.kept?.get(row.id);
    const [nowOf, hiddenOf] = [countIn(live, row.id), countIn(hidden, row.id)];
    return {
      name,
      ...(marks.includes('RENAMED') && row.live && { oldName: row.live.name }),
      marks,
      ...(edited && { edited }),
      ...(row.live?.follows && { follows: true as const }),
      objects: REPORT_TYPES.map((type) => ({ type, now: nowOf(type), hidden: hiddenOf(type) })),
    };
  });

  const emptied = districts.filter(({ id, live: known, staged, stagedBuildings }) => {
    const isStaying = known !== null && known.isActive && (staged !== null || known.isEdited);
    const buildings = live.filter((it) => it.districtId === id && it.type === 'BUILDING');
    const kept = sum(buildings.map((it) => it.kept));
    const now = sum(buildings.map((it) => it.count));
    return isStaying && isEmptied({ now, after: stagedBuildings + kept });
  });

  const quality = await buildReport(db, cityId);
  return {
    hasDistricts: districts.some(({ staged }) => staged !== null),
    hasObjects: inside[0]?.hasObjects === true,
    emptied: emptied.map(({ live: known }) => known!.name),
    effects: {
      hiddenObjects: hidden.flatMap(({ ids }) => ids),
      goneDistricts: districts.flatMap((row) =>
        row.live && districtMarks(row).includes('DISAPPEARING')
          ? [{ id: row.id, name: row.live.name }]
          : [],
      ),
    },
    report: {
      upToDate: !basis.isMapOutdated && isUpToDate(objects, figures),
      ...(basis.dataDate && { dataDate: basis.dataDate.toISOString() }),
      ...(basis.mapPublishedAt && { mapPublishedAt: basis.mapPublishedAt.toISOString() }),
      sourceName: basis.sourceName,
      objects,
      movedObjects: sum(updated.map(({ moved }) => moved)),
      districts: figures,
      editedDistricts: districts.filter((it) => it.live?.isActive && it.live.isEdited).length,
      quality: {
        buildingsWithoutAddress: quality.buildingsWithoutAddress,
        objectsOutsideDistricts: quality.objectsOutsideDistricts,
        overlappingBuildings: quality.overlappingBuildings,
        overlappingDistricts: quality.overlappingDistricts,
        distantLabels: quality.distantLabels,
      },
    },
  };
}
