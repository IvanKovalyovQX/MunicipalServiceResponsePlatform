import { randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext } from '@playwright/test';
import type { UnitPage } from '@msrp/contracts';
import pg from 'pg';
import { stackEnv } from '../stack/env.ts';
import { CITY_A } from './fixtures/people.ts';

/** A city of its own: other tests count the units of the seeded ones. */
const CITY = randomUUID();
const [FIRST, SECOND] = [randomUUID(), randomUUID()];
const geo = new pg.Client({ connectionString: stackEnv().GEO_DATABASE_URL });
const name = (uk: string, en: string) => JSON.stringify({ uk, en });
/** The stack synchronises every second. */
const SOON = { timeout: 20_000 };

test.beforeAll(async () => {
  await geo.connect();
  await geo.query(
    `INSERT INTO city (id, name, timezone, boundary, status)
     SELECT $1, $2, timezone, boundary, 'ACTIVE' FROM city WHERE id = $3`,
    [CITY, name('Місто синхронізації', 'Synchronised City'), CITY_A],
  );
  for (const [id, title] of [
    [FIRST, name('Перший район', 'First District')],
    [SECOND, name('Другий район', 'Second District')],
  ]) {
    await geo.query(
      `INSERT INTO district (id, city_id, name, boundary, status)
       SELECT $1, $2, $3, boundary, 'ACTIVE' FROM city WHERE id = $2`,
      [id, CITY, title],
    );
  }
  await geo.query('INSERT INTO map_release (id, city_id, published_at) VALUES ($1, $2, now())', [
    randomUUID(),
    CITY,
  ]);
});
test.afterAll(async () => {
  await geo.query(`UPDATE city SET status = 'DISABLED' WHERE id = $1`, [CITY]);
  await geo.end();
});

const units = async (request: APIRequestContext) => {
  const res = await request.get(`/api/v1/cities/${CITY}/units?limit=100`);
  const { items } = (await res.json()) as Partial<UnitPage>;
  return { status: res.status(), items: items ?? [] };
};
const count = async (request: APIRequestContext) => (await units(request)).items.length;
const setDistrict = (status: 'ACTIVE' | 'HIDDEN') =>
  geo.query('UPDATE district SET status = $2 WHERE id = $1', [SECOND, status]);

test('AC-10 D-02 D-03 ADM-04: a city fills itself, and a hidden district comes back unchanged', async ({
  request,
}) => {
  await expect.poll(() => count(request), SOON).toBe(10);
  const { items: before } = await units(request);
  const categories = await request.get(`/api/v1/cities/${CITY}/categories`);
  expect(((await categories.json()) as { items: unknown[] }).items).toHaveLength(5);

  await setDistrict('HIDDEN');
  await expect.poll(() => count(request), SOON).toBe(5);
  expect((await units(request)).items).toEqual(
    before.filter(({ districtId }) => districtId === FIRST),
  );
  await setDistrict('ACTIVE');
  await expect.poll(() => count(request), SOON).toBe(10);
  expect((await units(request)).items).toEqual(before);
});

test('stage1-complaints AC-42 D-07: without a setting there are no limits to show', async ({
  request,
}) => {
  await expect.poll(() => count(request), SOON).toBe(10);
  const limits = () => request.get(`/api/v1/cities/${CITY}/limits`);
  expect((await limits()).status()).toBe(200);
  const catalog = new pg.Client({ connectionString: stackEnv().CATALOG_DATABASE_URL });
  await catalog.connect();
  try {
    await catalog.query(`DELETE FROM setting WHERE city_id = $1 AND key = 'max_photos'`, [CITY]);
  } finally {
    await catalog.end();
  }
  const refused = await limits();
  expect(refused.status()).toBe(503);
  expect(await refused.json()).toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
});

test('AC-06 ADM-07: a disabled city disappears and returns with the same units', async ({
  request,
}) => {
  await expect.poll(() => count(request), SOON).toBe(10);
  const before = await units(request);
  const setCity = (status: string) =>
    geo.query('UPDATE city SET status = $2 WHERE id = $1', [CITY, status]);
  await setCity('DISABLED');
  await expect.poll(async () => (await units(request)).status, SOON).toBe(404);
  await setCity('ACTIVE');
  await expect.poll(() => units(request), SOON).toEqual(before);
});
