import { randomUUID } from 'node:crypto';
import type { BoundaryChanges, BoundaryDraft, GeoObject, Outline } from '@msrp/contracts';
import { expectSchema } from '../openapi.ts';
import { block, shape, type BoundaryCity } from './boundary-city.ts';
import { inGeo } from './map-update.ts';
import { expect } from './test.ts';
import type { Visitor } from './visitor.ts';

/** In metres from the south-west corner of the city: x, y, width and height. */
export type Box = readonly [x: number, y: number, width: number, height: number];
export const area = (...box: Box): Outline => shape([block(...box)]);

export interface Given {
  readonly box: Box;
  readonly type?: GeoObject['type'];
  readonly title?: string;
  readonly sortKey?: string;
  readonly status?: 'ACTIVE' | 'HIDDEN';
  readonly edited?: boolean;
}
export interface Placed {
  readonly id: string;
  readonly title: { readonly uk: string; readonly en: string };
  readonly detail: { readonly uk: string; readonly en: string };
  readonly bbox: readonly number[];
}
/** An object of a city that no import made. */
export async function addObject(
  cityId: string,
  districtId: string,
  { box, type = 'BUILDING', title = 'будинок', sortKey, status = 'ACTIVE', edited }: Given,
): Promise<Placed> {
  const id = randomUUID();
  const outline = area(...box);
  const names = { uk: title, en: `${title} en` };
  const detail = { uk: 'біля парку', en: 'near the park' };
  await inGeo(
    `INSERT INTO geo_object (id, city_id, district_id, type, address, geometry, status, title,
       detail, title_kind, sort_key, manually_edited_at)
     VALUES ($1, $2, $3, $4, $5, ST_SetSRID(ST_GeomFromGeoJSON($6), 4326), $7, $8, $9, 'OWN', $10,
       CASE WHEN $11 THEN now() END)`,
    [
      ...[id, cityId, districtId, type, title, JSON.stringify(outline), status],
      ...[JSON.stringify(names), JSON.stringify(detail), sortKey ?? title, edited ?? false],
    ],
  );
  const corners = outline.coordinates[0]![0]!;
  const [xs, ys] = [corners.map(([x]) => x), corners.map(([, y]) => y)];
  const bbox = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  return { id, title: names, detail, bbox };
}

/** Another published border, as if the map had always been so. */
export async function reshape(districtId: string, outline: Outline, edited = false) {
  const rows = await inGeo(
    `UPDATE district SET boundary = ST_SetSRID(ST_GeomFromGeoJSON($2), 4326),
       manually_edited_at = CASE WHEN $3 THEN now() END
     WHERE id = $1 RETURNING id`,
    [districtId, JSON.stringify(outline), edited],
  );
  expect(rows).toHaveLength(1);
}
/** As 12c-3c will do it: the outline of the draft becomes the border, with the mark of an edit. */
export async function publishAsEdited(cityId: string, districtId: string): Promise<void> {
  const rows = await inGeo(
    `UPDATE district d SET boundary = o.boundary, manually_edited_at = now()
     FROM boundary_draft_district o
     WHERE o.city_id = $1 AND o.district_id = $2 AND d.id = o.district_id RETURNING d.id`,
    [cityId, districtId],
  );
  expect(rows).toHaveLength(1);
}

export const changesPath = (
  { path }: Pick<BoundaryCity, 'path'>,
  { version, base }: Pick<BoundaryDraft, 'version' | 'base'>,
) => `${path}/changes?version=${version}&base=${base}`;
/** Of exactly this draft. */
export async function readChanges(
  visitor: Visitor,
  city: Pick<BoundaryCity, 'path'>,
  draft: Pick<BoundaryDraft, 'version' | 'base'>,
): Promise<BoundaryChanges> {
  const answer = await visitor.get(changesPath(city, draft), 200);
  expect(answer.headers()['cache-control']).toBe('no-store');
  return expectSchema('BoundaryChanges', await answer.json());
}
/** The new district of every object that moves, and null for one that would be in none. */
export const destinations = ({ moved, outside }: BoundaryChanges) => {
  expect([moved.total, outside.total]).toEqual([moved.items.length, outside.items.length]);
  return Object.fromEntries([
    ...moved.items.map((it) => [it.objectId, it.toDistrictId] as const),
    ...outside.items.map((it) => [it.objectId, null] as const),
  ]);
};
