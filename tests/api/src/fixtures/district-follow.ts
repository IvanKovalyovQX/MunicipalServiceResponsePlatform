import type { EditedDistrict } from '@msrp/contracts';
import type { OsmElement } from 'geo-service/map-import/domain/osm';
import type { CityData } from 'overpass-double';
import { pathOf as draftPathOf, readDraft, type BoundaryCity } from './boundary-city.ts';
import { changed, withDistricts, type Strip } from './kept-district.ts';
import {
  building,
  inGeo,
  mapCity,
  place,
  requests,
  type Edition,
  type MapCity,
} from './map-update.ts';
import { cityLog, newRelation, type CityLog } from './new-city.ts';
import { expect } from './test.ts';
import type { Visitor } from './visitor.ts';

/** stage3-district-follow: cities with edited districts that OpenStreetMap has otherwise. */
export const WEST = { uk: 'Західний район', en: 'West District' };
export const EAST = { uk: 'Східний район', en: 'East District' };

export const followPath = (cityId: string, districtId: string) =>
  `/admin/cities/${cityId}/districts/${districtId}/follow-osm`;
/** What the page knows about an edited district. */
export async function editedOf(
  visitor: Visitor,
  cityId: string,
  districtId: string,
): Promise<EditedDistrict | undefined> {
  const { districts } = await readDraft(visitor, { path: draftPathOf(cityId) });
  const found = districts.find((it) => it.districtId === districtId);
  expect(found, districtId).toBeDefined();
  return found!.edited;
}
/** With the version of now, as somebody does who has just opened the page. */
export async function follow(
  visitor: Visitor,
  cityId: string,
  districtId: string,
  wanted = true,
): Promise<void> {
  const { version } = (await editedOf(visitor, cityId, districtId))!;
  await visitor.call('PUT', followPath(cityId, districtId), { follow: wanted, version }, 204);
  await expectWaits(visitor, cityId, districtId, wanted);
}
export async function expectWaits(
  visitor: Visitor,
  cityId: string,
  districtId: string,
  waits: boolean,
): Promise<void> {
  const edited = await editedOf(visitor, cityId, districtId);
  expect(edited, 'still edited').toBeDefined();
  expect(edited!.followRequestedAt !== undefined, 'waits').toBe(waits);
}
/** The requests in the log, without the publications. */
export const followEntries = async (cityId: string): Promise<CityLog[]> =>
  (await cityLog(cityId)).filter(({ action }) => action.startsWith('DISTRICT_FOLLOW_'));

export interface FollowRow {
  readonly id: string;
  readonly name: { readonly uk: string; readonly en: string };
  readonly status: string;
  readonly version: number;
  readonly osm_id: number | null;
  readonly edited_at: Date | null;
  readonly requested_at: Date | null;
  /** In metres from the west of the city. */
  readonly from: number;
  readonly to: number;
}
export const rowsOf = (cityId: string) =>
  inGeo<FollowRow>(
    `SELECT id, name, status, version, osm_id::float8 AS osm_id, manually_edited_at AS edited_at,
       follow_requested_at AS requested_at,
       round((ST_XMin(boundary) - $2) / $3)::int AS "from",
       round((ST_XMax(boundary) - $2) / $3)::int AS "to"
     FROM district WHERE city_id = $1 ORDER BY id`,
    [cityId, place(0, 0).lon, place(1, 0).lon - place(0, 0).lon],
  );
export async function rowOf(cityId: string, districtId: string): Promise<FollowRow> {
  return (await rowsOf(cityId)).find(({ id }) => id === districtId)!;
}

/**
 * The marks of an earlier publication of borders. Before now, because the clock of the database can
 * be ahead of that of the service.
 */
export async function markEdited(...districtIds: readonly string[]): Promise<void> {
  const rows = await inGeo(
    `UPDATE district SET manually_edited_at = now() - interval '1 minute'
     WHERE id = ANY($1) RETURNING id`,
    [districtIds],
  );
  expect(rows).toHaveLength(districtIds.length);
}
/** A city of drawn borders that OpenStreetMap has too. Nothing serves its data. */
export async function followable(city: BoundaryCity) {
  const relation = newRelation();
  await inGeo('UPDATE city SET osm_relation_id = $2, osm_district_level = 7 WHERE id = $1', [
    ...[city.id, relation],
  ]);
  for (const id of city.districts) {
    await inGeo('UPDATE district SET osm_id = $2 WHERE id = $1', [id, newRelation()]);
  }
  await markEdited(...city.districts);
  return { ...city, relation };
}

type House = 'w1' | 'h1' | 'h2' | 'h3';
export interface FollowedCity extends MapCity {
  readonly westId: string;
  readonly eastId: string;
  readonly houses: Readonly<Record<House, OsmElement>>;
  /** What OpenStreetMap has: the border at 400 m, where it was before the edit. */
  readonly osm: Edition;
  /** As the stand-in answers about the borders that the admin drew. */
  readonly answer: (edition: Edition, other?: Partial<CityData>) => Promise<void>;
}
export const ADDRESS = 'вулиця Центральна';
/** Only borders that reach further east than this are borders of East. */
export const FAR_EAST = place(600, 0).lon;

/**
 * C of the criteria: the border of West and East was published at 500 m. `more` adds districts that
 * nobody edited.
 */
export async function followedCity(more?: (city: MapCity) => Edition): Promise<FollowedCity> {
  const city = await mapCity();
  const { first, west, east, freeId, relation } = city;
  const houses = {
    w1: building(freeId + 1, 'Ф1', 100, 100, 20),
    h1: building(freeId + 2, 'С1', 420, 100, 20),
    h3: building(freeId + 3, 'С3', 470, 100, 40),
    h2: building(freeId + 4, 'С2', 590, 100, 20),
  };
  const { w1, h1, h2, h3 } = houses;
  const extra = more?.(city);
  // Everything else lies in the west, so that only houses change their district.
  const edition = (border: number, buildings: Edition['buildings']): Edition => ({
    ...withDistricts(first, [
      ...[
        changed(first, west, { strip: [0, border] }),
        changed(first, east, { strip: [border, 800] }),
      ],
      ...(extra?.districts ?? []),
    ]),
    streets: first.streets.filter((it) => it.tags?.name === 'провулок Тихий'),
    areas: first.areas.filter((it) => it.tags?.leisure === 'park'),
    buildings: { ...buildings, ...extra?.buildings },
  });
  await city.serve(edition(500, { [west]: [w1, h1, h3], [east]: [h2] }));
  await city.command(true);
  const rows = await rowsOf(city.id);
  const idOf = (uk: string) => rows.find(({ name }) => name.uk === uk)!.id;
  const [westId, eastId] = [idOf(WEST.uk), idOf(EAST.uk)];
  await markEdited(westId, eastId);

  const osm = edition(400, { [west]: [w1], [east]: [h1, h3, h2] });
  const answer: FollowedCity['answer'] = (data, other = {}) =>
    city.serve(
      { ...data, buildings: { [relation]: [w1, h1, h3], ...data.buildings } },
      { borders: [{ eastOf: FAR_EAST, elements: [h3, h2] }], ...other },
    );
  await answer(osm);
  return { ...city, westId, eastId, houses, osm, answer };
}
/** With one more house in the west, so that there is something to publish. */
export function withHouse({ west, freeId }: MapCity, edition: Edition, number: string): Edition {
  const house = building(freeId + 10 + Number(number), number, 200, 20 + 20 * Number(number));
  const buildings = { ...edition.buildings, [west]: [...edition.buildings[west]!, house] };
  return { ...edition, buildings };
}
/** The same district of OpenStreetMap with other tags or another border. */
export const altered = (
  edition: Edition,
  id: number,
  other: { strip?: Strip; uk?: string; en?: string; newId?: number },
): Edition =>
  withDistricts(
    edition,
    edition.districts.map((it) => (it.id === id ? changed(edition, id, other) : it)),
  );

export interface PlacedHouse {
  readonly id: string;
  readonly district_id: string;
  readonly status: string;
}
/** By its number. */
export async function houseNow(cityId: string, number: string): Promise<PlacedHouse> {
  const rows = await inGeo<PlacedHouse>(
    'SELECT id, district_id, status FROM geo_object WHERE city_id = $1 AND address = $2',
    [cityId, `${ADDRESS}, ${number}`],
  );
  expect(rows, number).toHaveLength(1);
  return rows[0]!;
}
/** The borders that were asked about since `from`: that of West, that of East. */
export async function askedBorders({ relation }: MapCity, from: number) {
  const own = (await requests()).slice(from).filter((it) => it.relation === relation);
  const east = own.flatMap(({ eastmost }) => (eastmost === undefined ? [] : [eastmost]));
  return {
    west: east.filter((it) => it <= FAR_EAST).length,
    east: east.filter((it) => it > FAR_EAST).length,
  };
}
