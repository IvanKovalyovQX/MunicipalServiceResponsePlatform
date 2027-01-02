import { readFile } from 'node:fs/promises';
import { requireEnv } from '@msrp/service-kit';
import { migrateGeoDatabase } from 'geo-service/migrate';
import pg from 'pg';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { extractFeatures } from 'geo-service/map-import/domain/features';
import { parseOverpassResponse, type OsmElement } from 'geo-service/map-import/domain/osm';
import { TEST_CITY, testCityElements } from 'geo-service/map-import/domain/test-city';
import { inTransaction } from 'geo-service/map-import/import-city';
import { mergeCity } from 'geo-service/map-import/publish';
import { buildReport } from 'geo-service/map-import/report';
import { stageCity } from 'geo-service/map-import/stage';

const connectionString = requireEnv('GEO_TEST_DATABASE_URL');
// The suite empties the tables, so it must never run against another database.
if (new URL(connectionString).pathname !== '/geo_test') throw new Error('Not a test database');
const db = new pg.Client({ connectionString });
const NOW = new Date('2026-12-24T12:00:00Z');

beforeAll(async () => {
  await migrateGeoDatabase(connectionString);
  await db.connect();
});
afterAll(() => db.end());
beforeEach(() =>
  db.query(
    'TRUNCATE city, district, geo_object, geo_object_source, map_release, boundary_draft, boundary_draft_district, osm_import.district, osm_import.object',
  ),
);

async function runImport(elements: OsmElement[], city = TEST_CITY) {
  await inTransaction(db, () => stageCity(db, city.id, extractFeatures(elements)));
  return inTransaction(db, () => mergeCity(db, city, NOW));
}
async function idsByStatus(status: string): Promise<string[]> {
  const { rows } = await db.query<{ id: string }>(
    'SELECT id FROM geo_object WHERE status = $1 ORDER BY id',
    [status],
  );
  return rows.map(({ id }) => id);
}
const count = async (query: string) =>
  Number((await db.query<{ count: string }>(query)).rows[0]!.count);

test('streets are cut around buildings', async () => {
  await runImport(testCityElements());
  expect(await idsByStatus('ACTIVE')).toHaveLength(33);
  const shared = await count(`
    SELECT count(*) FROM geo_object s JOIN geo_object b
      ON s.type = 'STREET_SEGMENT' AND b.type = 'BUILDING'
      AND ST_Area(ST_Intersection(s.geometry, b.geometry)::geography) > 0.01`);
  expect(shared).toBe(0);
});

test('an object on a boundary belongs to the district with its largest share', async () => {
  const elements = testCityElements();
  const building = elements.find((element) => element.type === 'way' && element.tags?.building);
  if (building?.type !== 'way') throw new Error('No building');
  // The boundary is 400 m east of the origin: 10 m of this building are west of it, 30 m are east.
  const degreesPerMetre = 1 / (111_195 * Math.cos((49 * Math.PI) / 180));
  const [west, east] = [31 + 390 * degreesPerMetre, 31 + 430 * degreesPerMetre];
  const geometry = [
    { lon: west, lat: 49.0002 },
    { lon: east, lat: 49.0002 },
    { lon: east, lat: 49.0004 },
    { lon: west, lat: 49.0004 },
    { lon: west, lat: 49.0002 },
  ];
  await runImport([...elements, { ...building, id: 9999, geometry }]);
  const { rows } = await db.query(`
    SELECT d.name ->> 'en' AS name FROM geo_object_source s
    JOIN geo_object o ON o.id = s.object_id JOIN district d ON d.id = o.district_id
    WHERE s.osm_id = 9999`);
  expect(rows).toEqual([{ name: 'East District' }]);
});

test('a repeated import changes nothing', async () => {
  await runImport(testCityElements());
  const before = await idsByStatus('ACTIVE');
  expect(await runImport(testCityElements())).toEqual({ created: 0, updated: 0, hidden: 0 });
  expect(await idsByStatus('ACTIVE')).toEqual(before);
});

test('objects with the same outline keep their IDs', async () => {
  const { districts, objects } = extractFeatures(testCityElements());
  const copies = objects
    .filter(({ type }) => type === 'STREET_SEGMENT')
    .map((object) => ({ ...object, osmId: object.osmId + 7000, address: 'Copy' }));
  const run = async (list: typeof objects) => {
    await inTransaction(db, () => stageCity(db, TEST_CITY.id, { districts, objects: list }));
    return inTransaction(db, () => mergeCity(db, TEST_CITY, NOW));
  };
  await run([...objects, ...copies]);
  // The order of rows from OSM is not guaranteed.
  expect(await run([...copies, ...objects])).toEqual({ created: 0, updated: 0, hidden: 0 });
});

test('objects keep their IDs when OSM IDs change', async () => {
  await runImport(testCityElements());
  const before = await idsByStatus('ACTIVE');
  const renumbered = testCityElements().map((element) => ({ ...element, id: element.id + 5000 }));
  expect(await runImport(renumbered)).toMatchObject({ created: 0, hidden: 0 });
  expect(await idsByStatus('ACTIVE')).toEqual(before);
});

test('an object missing from OSM is hidden and returns with the same ID', async () => {
  await runImport(testCityElements());
  const before = await idsByStatus('ACTIVE');
  const withoutPark = testCityElements().filter(({ tags }) => tags?.leisure !== 'park');
  expect(await runImport(withoutPark)).toEqual({ created: 0, updated: 0, hidden: 1 });
  expect(await idsByStatus('HIDDEN')).toHaveLength(1);
  await runImport(testCityElements());
  expect(await idsByStatus('ACTIVE')).toEqual(before);
});

test('manual edits survive an import', async () => {
  await runImport(testCityElements());
  await db.query(`
    UPDATE geo_object SET address = 'Edited', status = 'HIDDEN', manually_edited_at = now()
    WHERE address = 'Тестовий парк'`);
  await db.query(`
    UPDATE district SET boundary = ST_Multi(ST_Envelope(ST_Buffer(boundary, 0.0001))),
      manually_edited_at = now() WHERE name ->> 'en' = 'West District'`);
  const boundary = `SELECT ST_AsText(boundary) AS wkt FROM district WHERE name ->> 'en' = 'West District'`;
  const edited = (await db.query(boundary)).rows;

  await runImport(testCityElements());
  expect(
    await count(`SELECT count(*) FROM geo_object WHERE address = 'Edited' AND status = 'HIDDEN'`),
  ).toBe(1);
  expect((await db.query(boundary)).rows).toEqual(edited);
});

test('a fragment of real Kyiv data gives valid geometries', async () => {
  const file = new URL('fixtures/kyiv-podil.json', import.meta.url);
  const elements = parseOverpassResponse(await readFile(file, 'utf8'));
  await runImport(elements);
  const report = await buildReport(db, TEST_CITY.id);
  expect(report).toMatchObject({ districts: 2, objectsOutsideDistricts: 0 });
  // The number of sources in the saved file; every one must produce an object.
  const buildings = elements.filter(({ tags }) => tags?.building).length;
  expect(report.buildings).toBe(buildings);
  const streets = elements.filter(({ type, tags }) => type === 'way' && tags?.highway).length;
  expect(
    await count(
      `SELECT count(DISTINCT osm_id) FROM osm_import.object WHERE type = 'STREET_SEGMENT'`,
    ),
  ).toBe(streets);
  expect(report.areas).toBeGreaterThan(5);
  expect(
    await count(
      'SELECT count(*) FROM geo_object WHERE NOT ST_IsValid(geometry) OR ST_IsEmpty(geometry)',
    ),
  ).toBe(0);
});
