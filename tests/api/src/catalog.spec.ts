import { createHash } from 'node:crypto';
import { expect, test, type APIRequestContext } from '@playwright/test';
import pg from 'pg';
import { stackEnv } from '../stack/env.ts';
import { CITY_A, rootVisitor } from './fixtures/people.ts';
import { expectSchema } from './openapi.ts';

const UNKNOWN = '00000000-0000-4000-8000-000000000000';
const CODES = ['public-amenities', 'plumbing', 'electrical', 'road', 'repair'];
const path = (list: string, cityId = CITY_A) => `/api/v1/cities/${cityId}/${list}`;

/** Written again from the specification, so that the service is not compared with itself. */
function expectedId(name: string): string {
  const namespace = Buffer.from('5b0f6c1e3a524d0b9d0e7a4b1c2d3e4f', 'hex');
  const hex = createHash('sha1').update(namespace).update(name).digest('hex');
  const variant = ((parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(18, 20)}-${hex.slice(20, 32)}`;
}

async function walk(request: APIRequestContext, list: 'units' | 'categories') {
  const items: unknown[] = [];
  let cursor: string | null = null;
  do {
    const params = { limit: 1, ...(cursor === null ? {} : { cursor }) };
    const res = await request.get(path(list), { params });
    const page = (await res.json()) as { items: unknown[]; nextCursor: string | null };
    expect(page.items).toHaveLength(1);
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor !== null && items.length < 50);
  return items;
}

test('AC-03 STF-01 ADM-06: units have permanent IDs and a fixed order', async ({ request }) => {
  const res = await request.get(path('units'));
  expect(res.status()).toBe(200);
  const { items, nextCursor } = expectSchema('UnitPage', await res.json());
  expect(nextCursor).toBeNull();
  const districts = [...new Set(items.map(({ districtId }) => districtId))];
  expect(districts).toEqual(districts.toSorted());
  expect(items.map(({ id }) => id)).toEqual(
    districts.flatMap((district) => CODES.map((code) => expectedId(`${district}:${code}`))),
  );
  expect(items).toHaveLength(10);
  expect(items.map(({ name }) => name)).toContainEqual({
    uk: 'Електрослужба, Західний район',
    en: 'Electrical service, West District',
  });
  expect(await walk(request, 'units')).toEqual(items);
});

test('AC-04 CMP-02: a guest sees five categories with examples', async ({ request }) => {
  const res = await request.get(path('categories'));
  expect(res.status()).toBe(200);
  const { items } = expectSchema('CategoryPage', await res.json());
  expect(items.map(({ name }) => name.uk)).toEqual([
    'Благоустрій',
    'Проблеми з водопостачанням і трубами',
    'Проблеми з електрикою',
    'Дорожнє покриття',
    'Ремонтні роботи',
  ]);
  expect(items[3]?.examples).toEqual({
    uk: 'Яма, проблема на проїжджій частині',
    en: 'Pothole, problem on the roadway',
  });
  expect(items.every(({ enabled }) => enabled)).toBe(true);
  expect(await walk(request, 'categories')).toEqual(items);
});

test('AC-05 DF-14: wrong parameters are refused, never a server error', async ({ request }) => {
  const missing = Buffer.from(UNKNOWN).toString('base64url');
  for (const list of ['units', 'categories']) {
    const cases: [string, number, string][] = [
      [path(list, UNKNOWN), 404, 'NOT_FOUND'],
      [path(list, 'abc'), 400, 'VALIDATION_FAILED'],
      ...['limit=0', 'limit=1000', 'cursor=abc', `cursor=${missing}`].map(
        (query): [string, number, string] => [`${path(list)}?${query}`, 400, 'VALIDATION_FAILED'],
      ),
    ];
    for (const [address, status, code] of cases) {
      const res = await request.get(address);
      const body = expectSchema('Problem', await res.json());
      expect([res.status(), body.code], address).toEqual([status, code]);
    }
  }
});

test('AC-07 D-01 ROLE-02: nobody can change the catalog or read its settings', async () => {
  const database = new pg.Client({ connectionString: stackEnv().CATALOG_DATABASE_URL });
  await database.connect();
  const rows = async () => {
    const tables = ['category', 'department', 'unit', 'routing_rule', 'setting'];
    return Promise.all(
      [...tables, 'rejection_reason'].map(
        async (table) =>
          (await database.query(`SELECT t::text FROM ${table} t ORDER BY 1`)).rows as unknown[],
      ),
    );
  };
  try {
    const before = await rows();
    expect(before.every((table) => table.length > 0)).toBe(true);
    const root = await rootVisitor();
    const city = `/cities/${CITY_A}`;
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE'] as const) {
      for (const target of [`${city}/categories`, `${city}/units`, '/admin/categories']) {
        const res = await root.call(method, target, {});
        expect(res.status(), `${method} ${target}`).toBe(404);
      }
    }
    for (const list of ['routing-rules', 'settings', 'rejection-reasons']) {
      expect((await root.get(`${city}/${list}`)).status(), list).toBe(404);
    }
    expect(await rows()).toEqual(before);
  } finally {
    await database.end();
  }
});
