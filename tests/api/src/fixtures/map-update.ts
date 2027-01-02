import { execFile } from 'node:child_process';
import { randomInt, randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import type { CityMapUpdate, MapEffects, MapReport } from '@msrp/contracts';
import type { OsmElement, OsmRelation } from 'geo-service/map-import/domain/osm';
import { testCityElements } from 'geo-service/map-import/domain/test-city';
import type { CityData, SeenRequest } from 'overpass-double';
import { OVERPASS, stackEnv } from '../../stack/env.ts';
import { expectSchema } from '../openapi.ts';
import { query } from './complaints.ts';
import { expect } from './test.ts';
import type { Visitor } from './visitor.ts';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const DATE = '2027-01-01T06:00:00.000Z';

export const inGeo = <T extends object>(text: string, values: unknown[] = []) =>
  query<T & Record<string, unknown>>(stackEnv().GEO_DATABASE_URL, text, values);

const isStreet = (it: OsmElement) => it.tags?.highway !== undefined && it.type === 'way';
/** The test city stands in a row of two blocks of 400 m, West and then East. */
export const ORIGIN = { lat: 49, lon: 31 };
const METRES = 111_195;
export const place = (x: number, y: number) => ({
  lat: ORIGIN.lat + y / METRES,
  lon: ORIGIN.lon + x / (METRES * Math.cos((ORIGIN.lat * Math.PI) / 180)),
});
export const box = (x: number, y: number, width: number, height: number) => [
  ...[place(x, y), place(x + width, y), place(x + width, y + height), place(x, y + height)],
  place(x, y),
];

export interface Edition {
  readonly districts: OsmElement[];
  readonly streets: OsmElement[];
  readonly areas: OsmElement[];
  readonly buildings: Record<string, OsmElement[]>;
}

/** What OpenStreetMap says about the city, in the layers that an import asks for. */
export function firstEdition(firstId: number): Edition {
  const all = testCityElements(firstId);
  const districts = all.filter((it): it is OsmRelation => it.type === 'relation');
  const buildings = all.filter((it) => it.tags?.building !== undefined);
  const [west, east] = districts;
  const isEast = (it: OsmElement) =>
    it.type === 'way' && (it.geometry[0]?.lon ?? 0) >= place(400, 0).lon;
  return {
    districts,
    streets: all.filter(isStreet),
    areas: all.filter((it) => it.type !== 'relation' && !buildings.includes(it) && !isStreet(it)),
    buildings: {
      [west!.id]: buildings.filter((it) => !isEast(it)),
      [east!.id]: buildings.filter(isEast),
    },
  };
}

export interface CommandResult {
  readonly code: number;
  readonly output: string;
}
export interface MapCity {
  readonly id: string;
  readonly name: string;
  readonly relation: number;
  readonly first: Edition;
  readonly west: number;
  readonly east: number;
  /** An ID that the data does not use. */
  readonly freeId: number;
  /** Sets what the stand-in answers about the city. */
  readonly serve: (edition: Edition, other?: Partial<CityData>, relation?: number) => Promise<void>;
  /** The import command, as an operator runs it. */
  readonly command: (publish: boolean, relation?: number) => Promise<void>;
  /** The same with any flags, for a command that is expected to refuse. */
  readonly run: (flags: readonly string[], relation?: number) => Promise<CommandResult>;
  /** The download that the command reads. */
  readonly saved: string;
  readonly close: () => Promise<void>;
}

export const withTags = (
  elements: readonly OsmElement[],
  id: number,
  tags: Record<string, string>,
) => elements.map((it) => (it.id === id ? { ...it, tags: { ...it.tags, ...tags } } : it));
/** In Tsentralna Street. */
export const building = (
  id: number,
  number: string,
  x: number,
  y: number,
  width = 30,
): OsmElement => ({
  ...{ type: 'way', id, nodes: [0, 1, 2, 3, 0].map((corner) => id * 1000 + corner) },
  tags: { building: 'yes', 'addr:street': 'вулиця Центральна', 'addr:housenumber': number },
  geometry: box(x, y, width, 18),
});
/** Without house 8 of West, with a house 10 and with another number of house 1. */
export function secondEdition({ first, west, freeId }: MapCity): Edition {
  const houses = first.buildings[west]!;
  const numbered = (number: string) =>
    houses.find((it) => it.tags?.['addr:housenumber'] === number)!.id;
  const changed = withTags(houses, numbered('1'), { 'addr:housenumber': '1А' });
  return {
    ...first,
    buildings: {
      ...first.buildings,
      [west]: [
        ...changed.filter((it) => it.id !== numbered('8')),
        building(freeId + 50, '10', 300, 340),
      ],
    },
  };
}
export const withoutEast = ({ first, west, east }: MapCity): Edition => ({
  ...first,
  buildings: { [west]: first.buildings[west]! },
  districts: first.districts.filter((it) => it.id !== east),
});
/** The object of a house. Number 1 is in both districts: then the one of West. */
export async function houseOf(cityId: string, number: string): Promise<string> {
  const [row] = await inGeo<{ id: string }>(
    `SELECT o.id FROM geo_object o JOIN district d ON d.id = o.district_id
     WHERE o.city_id = $1 AND o.type = 'BUILDING' AND o.address = $2
     ORDER BY d.name->>'uk' = 'Західний район' DESC LIMIT 1`,
    [cityId, `вулиця Центральна, ${number}`],
  );
  return row!.id;
}

/** Sets what the stand-in answers about a relation. */
export async function serveData(
  relation: number,
  edition: Edition,
  other: Partial<CityData> = {},
): Promise<void> {
  const data: CityData = { ...edition, date: DATE, ...other };
  const url = `${OVERPASS}/control/${relation}`;
  const answer = await fetch(url, { method: 'PUT', body: JSON.stringify(data) });
  expect(answer.status).toBe(200);
}

/** A city that only these tests use. It is made by the import command. */
export async function mapCity(): Promise<MapCity> {
  const id = randomUUID();
  const firstId = randomInt(10_000_000, 2_000_000_000);
  const relation = randomInt(10_000_000, 2_000_000_000);
  // Letters only, as the command wants.
  const name = `test-${[...id.replaceAll('-', '')].map((it) => String.fromCharCode(97 + parseInt(it, 16))).join('')}`;
  const saved = `${ROOT}.cache/osm/${name}`;
  const folder = await mkdtemp(`${tmpdir()}/msrp-map-`);
  const first = firstEdition(firstId);
  const [west, east] = first.districts.map((it) => it.id);

  const serve: MapCity['serve'] = (edition, other = {}, area = relation) =>
    serveData(area, edition, other);
  const run: MapCity['run'] = async (flags, area = relation) => {
    const env = { ...process.env, ...stackEnv(), OSM_CITIES_DIR: folder };
    // The settings of development, which the tests have read too, name the real server.
    if (new URL(env.OVERPASS_URL).hostname !== '127.0.0.1') throw new Error('Not the stand-in');
    const city = {
      ...{ id, name: { uk: `Місто ${name}`, en: `City ${name}` }, timezone: 'Europe/Kyiv' },
      ...{ osmRelationId: area, districtAdminLevel: 7 },
    };
    await writeFile(`${folder}/${name}.json`, JSON.stringify(city));
    const args = ['--filter', 'osm-import', 'start', name, ...flags];
    return new Promise((resolve) => {
      execFile('pnpm', args, { cwd: ROOT, env }, (error, stdout, stderr) =>
        resolve({ code: error ? 1 : 0, output: `${stdout}\n${stderr}` }),
      );
    });
  };
  const command: MapCity['command'] = async (publish, area) => {
    const { code, output } = await run(['--refresh', ...(publish ? ['--publish'] : [])], area);
    expect(code, output).toBe(0);
  };
  const close = async () => {
    await inGeo(`UPDATE city SET status = 'DISABLED' WHERE id = $1`, [id]);
    for (const path of [
      ...[folder, saved, `${saved}.next`, `${saved}.old`],
      `${ROOT}.cache/osm/tiles-${id}`,
    ]) {
      await rm(path, { recursive: true, force: true });
    }
  };
  return {
    ...{ id, name, relation, first, west: west!, east: east!, freeId: firstId + 900 },
    ...{ serve, command, run, saved, close },
  };
}

export const requests = async () =>
  (await (await fetch(`${OVERPASS}/control/requests`)).json()) as SeenRequest[];

export const pathOf = (cityId: string) => `/admin/cities/${cityId}/map-update`;
export async function readUpdate(visitor: Visitor, cityId: string): Promise<CityMapUpdate> {
  const answer = await visitor.get(pathOf(cityId), 200);
  expect(answer.headers()['cache-control']).toBe('no-store');
  return expectSchema('CityMapUpdate', await answer.json());
}
export async function start(visitor: Visitor, cityId: string): Promise<CityMapUpdate> {
  const answer = await visitor.post(pathOf(cityId), {}, 202);
  return expectSchema('CityMapUpdate', await answer.json());
}
export const cancel = (visitor: Visitor, cityId: string, updateId: string, expected?: number) =>
  visitor.post(`${pathOf(cityId)}/${updateId}/cancel`, {}, expected);

export const publish = (
  visitor: Visitor,
  cityId: string,
  updateId: string,
  body: object = {},
  expected?: number,
) => visitor.post(`${pathOf(cityId)}/${updateId}/publish`, body, expected);
export async function effectsOf(
  visitor: Visitor,
  cityId: string,
  updateId: string,
): Promise<MapEffects> {
  const answer = await visitor.get(`${pathOf(cityId)}/${updateId}/effects`, 200);
  return expectSchema('MapEffects', await answer.json());
}

/** Waits for the end of the update that runs, whatever it is. */
export async function ended(visitor: Visitor, cityId: string) {
  let found: CityMapUpdate['update'];
  await expect
    .poll(
      async () => {
        found = (await readUpdate(visitor, cityId)).update;
        return found?.state;
      },
      // A publication draws the map of the whole city.
      { timeout: 90_000, intervals: [300] },
    )
    .not.toMatch(/QUEUED|PREPARING|CONFIRMED|PUBLISHING/);
  return found!;
}
export async function report(visitor: Visitor, cityId: string): Promise<[string, MapReport]> {
  await start(visitor, cityId);
  const { id, state, failure, report: found } = await ended(visitor, cityId);
  expect([state, failure]).toEqual(['READY', undefined]);
  return [id, found!];
}

/** Everything that residents could notice, as it is stored. */
export async function liveRows(cityId: string) {
  const [city] = await inGeo(
    `SELECT name, boundary::text, status, default_language, version FROM city WHERE id = $1`,
    [cityId],
  );
  const rows = async (text: string) =>
    (await inGeo<{ row: string }>(text, [cityId])).map(({ row }) => row);
  return {
    city,
    districts: await rows(`SELECT d::text AS row FROM district d WHERE city_id = $1 ORDER BY id`),
    objects: await rows(`SELECT o::text AS row FROM geo_object o WHERE city_id = $1 ORDER BY id`),
    sources: await rows(
      `SELECT s::text AS row FROM geo_object_source s JOIN geo_object o ON o.id = s.object_id
       WHERE o.city_id = $1 ORDER BY o.id`,
    ),
    releases: await rows(`SELECT r::text AS row FROM map_release r WHERE city_id = $1 ORDER BY id`),
  };
}
/** The staged rows, without their own numbers, which every import makes anew. */
export const stagedRows = async (cityId: string) =>
  (
    await inGeo<{ row: string }>(
      `SELECT concat_ws('|', type, osm_type, osm_id, update_id, id) AS row
       FROM osm_import.object WHERE city_id = $1 ORDER BY id`,
      [cityId],
    )
  ).map(({ row }) => row);
