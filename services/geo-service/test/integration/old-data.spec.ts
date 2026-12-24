import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createDatabase, startGeo, type Geo } from './harness.ts';

const TEST_CITY = '11111111-1111-4111-8111-111111111111';
const release1 = new URL(
  '../../../../tools/osm-import/test/fixtures/release-1.sql',
  import.meta.url,
);
let geo: Geo;
beforeAll(async () => {
  geo = await startGeo(await createDatabase(await readFile(release1, 'utf8')));
});
afterAll(() => geo.stop());

const idOf = async (where: string) =>
  (await geo.db.query<{ id: string }>(`SELECT id FROM geo_object WHERE ${where} LIMIT 1`)).rows[0]!
    .id;

test('AC-44, DF-19: before the update, objects show their address and the search is unavailable', async () => {
  const house = await idOf(`address = 'вулиця Центральна, 4'`);
  expect((await geo.get(`/objects/${house}`)).body).toMatchObject({
    title: { uk: 'вулиця Центральна, 4', en: 'вулиця Центральна, 4' },
    detail: null,
  });
  const unnamed = await idOf(`address IS NULL AND type = 'BUILDING'`);
  expect((await geo.get(`/objects/${unnamed}`)).body).toMatchObject({
    title: { uk: 'Будівля', en: 'Building' },
  });
  const section = await idOf(`type = 'STREET_SEGMENT'`);
  expect((await geo.get(`/objects/${section}/segments`)).body.items).toHaveLength(1);
  expect((await geo.get(`/objects/${house}/nearby`)).status).toBe(200);

  const query = new URLSearchParams({ cityId: TEST_CITY, q: 'центральна' });
  expect(await geo.get(`/objects/search?${query.toString()}`)).toMatchObject({
    status: 503,
    body: { code: 'SERVICE_UNAVAILABLE' },
  });
  expect((await geo.get('/cities')).body.items).toHaveLength(1);
});
