import { randomUUID } from 'node:crypto';
import type {
  BoundaryDraft,
  BoundaryDraftChange,
  BoundaryProblem,
  Outline,
  Position,
} from '@msrp/contracts';
import { MAP_DATA_VERSION } from 'geo-service/tiles';
import { expect } from './test.ts';
import { expectSchema } from '../openapi.ts';
import { inGeo, place } from './map-update.ts';
import { mark } from './new-city.ts';
import type { Visitor } from './visitor.ts';

/** Places are in metres from the south-west corner of the city. */
export const at = (x: number, y: number): Position => {
  const { lat, lon } = place(x, y);
  return [Number(lon.toFixed(7)), Number(lat.toFixed(7))];
};
type Metres = readonly [number, number];
/** A ring through these places, closed. Counter-clockwise when they are. */
export const ring = (...places: readonly Metres[]): Position[] =>
  [...places, places[0]!].map(([x, y]) => at(x, y));
export const block = (x: number, y: number, width: number, height: number) =>
  ring([x, y], [x + width, y], [x + width, y + height], [x, y + height]);
/** Of areas, each with its exterior ring and then its holes. */
export const shape = (...coordinates: Position[][][]): Outline => ({
  ...{ type: 'MultiPolygon', coordinates },
});
export const WEST = shape([block(0, 0, 400, 400)]);
export const EAST = shape([block(400, 0, 400, 400)]);

export interface BoundaryCity {
  readonly id: string;
  readonly path: string;
  /** In the order in which the shapes were given. */
  readonly districts: readonly string[];
}
const names = (what: string) => JSON.stringify({ uk: `Район ${what}`, en: `District ${what}` });
const made: string[] = [];

export async function addOutlined(cityId: string, outline: Outline): Promise<string> {
  const id = randomUUID();
  await inGeo(
    `INSERT INTO district (id, city_id, name, boundary, status)
     VALUES ($1, $2, $3, ST_GeomFromGeoJSON($4), 'ACTIVE')`,
    [id, cityId, names(id), JSON.stringify(outline)],
  );
  return id;
}
export const release = (cityId: string) =>
  inGeo(
    `INSERT INTO map_release (id, city_id, published_at, data_version) VALUES ($1, $2, now(), $3)`,
    [randomUUID(), cityId, MAP_DATA_VERSION],
  );

/** A published city of its own with exactly these districts. */
export async function boundaryCity(...shapes: readonly Outline[]): Promise<BoundaryCity> {
  const id = randomUUID();
  made.push(id);
  const name = JSON.stringify({ uk: `Межі ${mark()}`, en: `Boundaries ${mark()}` });
  await inGeo(
    `INSERT INTO city (id, name, timezone, boundary, status)
     SELECT $1, $2, 'Europe/Kyiv', ST_Multi(ST_Union(ST_GeomFromGeoJSON(shape))), 'ACTIVE'
     FROM unnest($3::text[]) AS t (shape)`,
    [id, name, shapes.map((it) => JSON.stringify(it))],
  );
  const districts: string[] = [];
  for (const outline of shapes) districts.push(await addOutlined(id, outline));
  await release(id);
  return { id, path: pathOf(id), districts };
}
export const pathOf = (cityId: string) => `/admin/cities/${cityId}/boundary-draft`;

/** Nobody can delete a city, so those of a file are closed. Only their own drafts go. */
export async function closeBoundaryCities(): Promise<void> {
  for (const id of made.splice(0)) {
    await inGeo('DELETE FROM boundary_draft_district WHERE city_id = $1', [id]);
    await inGeo('DELETE FROM boundary_draft WHERE city_id = $1', [id]);
    await inGeo(`UPDATE city SET status = 'DISABLED' WHERE id = $1`, [id]);
  }
}

export async function readDraft(visitor: Visitor, { path }: Pick<BoundaryCity, 'path'>) {
  const answer = await visitor.get(path, 200);
  return expectSchema('BoundaryDraft', await answer.json());
}
/** By the ID of a district. */
export type Outlines = Readonly<Record<string, Outline>>;
export const changeOf = (
  { version, base }: Pick<BoundaryDraft, 'version' | 'base'>,
  outlines: Outlines,
): BoundaryDraftChange => ({
  ...{ version, base },
  districts: Object.entries(outlines).map(([districtId, outline]) => ({ districtId, outline })),
});
export const sendDraft = (
  visitor: Visitor,
  { path }: Pick<BoundaryCity, 'path'>,
  body: object,
  expected?: number,
) => visitor.call('PUT', path, body, expected);

/** With the version and the base of now. */
export async function saveDraft(
  visitor: Visitor,
  city: BoundaryCity,
  outlines: Outlines,
): Promise<BoundaryDraft> {
  const body = changeOf(await readDraft(visitor, city), outlines);
  const answer = await sendDraft(visitor, city, body, 200);
  return expectSchema('BoundaryDraft', await answer.json());
}
/** Without the outlines, which have tests of their own. */
export const listed = (problems: readonly BoundaryProblem[] | undefined) =>
  problems?.map(({ kind, districtIds, published }) => ({ kind, districtIds, published }));

/** The addresses of the map files of the shown districts. */
export const filesOf = ({ districts }: BoundaryDraft) => districts.map(({ tilesUrl }) => tilesUrl);
/** What does not change with a publication that leaves the districts as they are. */
export const withoutFiles = (draft: BoundaryDraft): BoundaryDraft => ({
  ...draft,
  districts: draft.districts.map(({ districtId, name, outline }) => ({
    districtId,
    name,
    outline,
  })),
});
export async function newestRelease(cityId: string): Promise<string> {
  const [row] = await inGeo<{ id: string }>(
    'SELECT id FROM map_release WHERE city_id = $1 ORDER BY published_at DESC LIMIT 1',
    [cityId],
  );
  return row!.id;
}
/** Every shown district has a file of the newest map, and everybody can download it. */
export async function expectFiles(draft: BoundaryDraft, cityId: string): Promise<void> {
  const files = filesOf(draft);
  const place = `/${cityId}/${await newestRelease(cityId)}/`;
  expect(files.length).toBeGreaterThan(0);
  expect(new Set(files).size).toBe(files.length);
  for (const file of files) {
    expect(file).toContain(place);
    expect((await fetch(file!, { method: 'HEAD' })).status).toBe(200);
  }
}
