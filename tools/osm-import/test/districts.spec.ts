import type pg from 'pg';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import type { OsmElement } from 'geo-service/map-import/domain/osm';
import { testCityElements } from 'geo-service/map-import/domain/test-city';
import { extractFeatures } from 'geo-service/map-import/domain/features';
import { TEST_CITY } from 'geo-service/map-import/domain/test-city';
import { inTransaction } from 'geo-service/map-import/import-city';
import { districtChanges } from 'geo-service/map-import/report';
import { stageCity } from 'geo-service/map-import/stage';
import { emptyTables, openTestDatabase, runImport, withTags } from './kit.ts';

const [WEST, EAST] = [1, 2];
let db: pg.Client;
beforeAll(async () => {
  db = await openTestDatabase();
});
afterAll(() => db.end());
beforeEach(async () => {
  await emptyTables(db);
  await runImport(db, testCityElements());
});

async function districts() {
  const { rows } = await db.query<{
    id: string;
    uk: string;
    en: string;
    status: string;
    shape: string;
    objects: string[];
  }>(`
    SELECT d.id, name ->> 'uk' AS uk, name ->> 'en' AS en, status, ST_AsText(boundary) AS shape,
      ARRAY(SELECT o.id::text FROM geo_object o
        WHERE o.district_id = d.id AND o.status = 'ACTIVE' ORDER BY o.id) AS objects
    FROM district d ORDER BY ST_XMin(boundary), d.id`);
  return rows;
}
const renamed = (id: number, uk: string, en: string, elements = testCityElements()) =>
  withTags(elements, id, { name: uk, 'name:en': en });

test('AC-46: a renamed district keeps its ID and objects and shows the new name', async () => {
  const before = await districts();
  await runImport(db, renamed(WEST, 'Новий район', 'New District'));
  const [west, ...others] = await districts();
  expect(west).toEqual({ ...before[0], uk: 'Новий район', en: 'New District' });
  expect(others).toEqual(before.slice(1));
});

test('AC-46: it keeps its ID when OSM also gave it a new ID', async () => {
  const before = await districts();
  const elements = renamed(WEST, 'Новий район', 'New District').map((element) =>
    element.id === WEST ? { ...element, id: 900 } : element,
  );
  await runImport(db, elements);
  expect((await districts()).map(({ id }) => id)).toEqual(before.map(({ id }) => id));
});

test('AC-47: two districts can exchange their names', async () => {
  const before = await districts();
  const [west, east] = before;
  const swapped = renamed(WEST, east!.uk, east!.en, renamed(EAST, west!.uk, west!.en));
  await runImport(db, swapped);
  expect(await districts()).toEqual([
    { ...west, uk: east!.uk, en: east!.en },
    { ...east, uk: west!.uk, en: west!.en },
  ]);
});

test('AC-48: an edited district keeps name and boundary, and new objects join it', async () => {
  await db.query(
    `UPDATE district SET manually_edited_at = now() WHERE name ->> 'en' = 'West District'`,
  );
  const before = await districts();
  const kiosk: OsmElement = {
    type: 'node',
    id: 901,
    tags: { highway: 'bus_stop', name: 'Нова зупинка' },
    lat: 49.0001,
    lon: 31.0002,
  };
  await runImport(db, [...renamed(WEST, 'Новий район', 'New District'), kiosk]);
  const after = await districts();
  expect(after).toHaveLength(2);
  expect(after[0]).toMatchObject({ id: before[0]!.id, uk: before[0]!.uk, shape: before[0]!.shape });
  expect(after[0]!.objects).toHaveLength(before[0]!.objects.length + 1);
  expect(after[0]!.objects).toEqual(expect.arrayContaining(before[0]!.objects));
});

test('DF-23: a district that disappears is hidden, and its name can be used again', async () => {
  const before = await districts();
  const onlyWest = renamed(WEST, 'Східний район', 'East District').filter(({ id }) => id !== EAST);
  await runImport(db, onlyWest);
  const after = await districts();
  expect(after.map(({ id, uk, status }) => ({ id, uk, status }))).toEqual([
    { id: before[0]!.id, uk: 'Східний район', status: 'ACTIVE' },
    { id: before[1]!.id, uk: 'Східний район', status: 'HIDDEN' },
  ]);
});

test('DF-23: the report lists changed districts before anything is published', async () => {
  const elements = renamed(WEST, 'Новий район', 'New District').filter(({ id }) => id !== EAST);
  await inTransaction(db, () => stageCity(db, TEST_CITY.id, extractFeatures(elements)));
  expect(await districtChanges(db, TEST_CITY.id)).toEqual([
    { change: 'HIDDEN', district: 'Східний район', was: 'Східний район' },
    { change: 'RENAMED', district: 'Новий район', was: 'Західний район' },
  ]);
});
