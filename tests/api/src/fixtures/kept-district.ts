import { randomUUID } from 'node:crypto';
import type { OsmElement, OsmRelation } from 'geo-service/map-import/domain/osm';
import { box, inGeo, requests, type Edition, type MapCity } from './map-update.ts';
import { expect } from './test.ts';

/** From `x` to `to` in metres, as high as the test city. */
export type Strip = readonly [x: number, to: number];
const HEIGHT = 400;
const ringOf = ([x, to]: Strip) => box(x, 0, to - x, HEIGHT);

export interface DistrictRow {
  readonly id: string;
  readonly name: { readonly uk: string; readonly en: string };
  readonly status: string;
  readonly version: number;
  readonly edited: boolean;
  readonly outline: string;
}
export const districtsOf = (cityId: string) =>
  inGeo<DistrictRow>(
    `SELECT id, name, status, version, manually_edited_at IS NOT NULL AS edited,
       ST_AsText(boundary, 7) AS outline
     FROM district WHERE city_id = $1 ORDER BY id`,
    [cityId],
  );
export async function districtOf(cityId: string, uk: string): Promise<DistrictRow> {
  const found = (await districtsOf(cityId)).filter((it) => it.name.uk === uk);
  expect(found, uk).toHaveLength(1);
  return found[0]!;
}

/** As the publication of a draft will do it: the mark, and a border when one is given. */
export async function keep(districtId: string, strip?: Strip, hasOsmId = true): Promise<void> {
  const ring = strip && ringOf(strip).map(({ lon, lat }) => [lon, lat]);
  const outline = ring && JSON.stringify({ type: 'MultiPolygon', coordinates: [[ring]] });
  const rows = await inGeo(
    `UPDATE district SET manually_edited_at = now(), osm_id = CASE WHEN $3 THEN osm_id END,
       boundary = COALESCE(ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), boundary)
     WHERE id = $1 RETURNING id`,
    [districtId, outline ?? null, hasOsmId],
  );
  expect(rows).toHaveLength(1);
}

/** As 12c-3c will write it: a new map without data of its own. Returns its ID. */
export async function releaseOfBorders(cityId: string): Promise<string> {
  const id = randomUUID();
  const rows = await inGeo(
    `INSERT INTO map_release
       (id, city_id, published_at, data_version, update_id, data_date, data_release_id)
     SELECT $2, city_id, now(), data_version, update_id, data_date, COALESCE(data_release_id, id)
     FROM map_release WHERE city_id = $1 ORDER BY published_at DESC LIMIT 1 RETURNING id`,
    [cityId, id],
  );
  expect(rows).toHaveLength(1);
  return id;
}

export const withDistricts = (edition: Edition, districts: readonly OsmElement[]): Edition => ({
  ...edition,
  districts: [...districts],
});
/** The same district with other tags or another border. */
export function changed(
  edition: Edition,
  id: number,
  { strip, uk, en, newId = id }: { strip?: Strip; uk?: string; en?: string; newId?: number },
): OsmRelation {
  const found = edition.districts.find((it) => it.id === id) as OsmRelation;
  return {
    ...{ ...found, id: newId },
    tags: { ...found.tags, ...(uk && { name: uk }), ...(en && { 'name:en': en }) },
    ...(strip && { members: [{ type: 'way', role: 'outer', geometry: ringOf(strip) }] }),
  };
}

/** What was asked about this city since `from`. Other files use the same stand-in. */
export async function askedAbout({ relation, west, east }: MapCity, from = 0) {
  const own = [relation, west, east];
  return (await requests()).slice(from).filter((it) => it.relation && own.includes(it.relation));
}
