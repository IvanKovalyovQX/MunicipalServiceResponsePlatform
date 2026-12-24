import { expect, test, type APIRequestContext } from '@playwright/test';
import { PMTiles } from 'pmtiles';
import { expectSchema } from './openapi.ts';

/** Created by `pnpm db:seed`: 2 districts, 20 buildings, 10 street segments, 3 areas. */
const TEST_CITY = '11111111-1111-4111-8111-111111111111';
const UNKNOWN_CITY = '00000000-0000-4000-8000-000000000000';

async function listDistricts(request: APIRequestContext, query = '') {
  const res = await request.get(`/api/v1/cities/${TEST_CITY}/districts${query}`);
  expect(res.status()).toBe(200);
  return expectSchema('DistrictPage', await res.json());
}

interface TileMetadata {
  tilestats: { layers: { layer: string; count: number }[] };
}
async function layerCounts(url: string): Promise<Record<string, number>> {
  const metadata = (await new PMTiles(url).getMetadata()) as TileMetadata;
  return Object.fromEntries(metadata.tilestats.layers.map(({ layer, count }) => [layer, count]));
}

test('MAP-01: a guest sees published cities with a district map', async ({ request }) => {
  const res = await request.get('/api/v1/cities');
  expect(res.status()).toBe(200);
  const { items } = expectSchema('CityPage', await res.json());
  const city = items.find(({ id }) => id === TEST_CITY);
  expect(city?.name).toEqual({ uk: 'Тестове місто', en: 'Test City' });
  expect(await layerCounts(city!.tilesUrl)).toEqual({ districts: 2, district_labels: 2 });
});

test('MAP-03: district maps contain every building, street segment and area', async ({
  request,
}) => {
  const { items } = await listDistricts(request);
  expect(items.map(({ name }) => name.en).sort()).toEqual(['East District', 'West District']);

  const total = { buildings: 0, streets: 0, areas: 0 };
  for (const { tilesUrl } of items) {
    const counts = await layerCounts(tilesUrl);
    total.buildings += counts.buildings ?? 0;
    total.streets += counts.streets ?? 0;
    total.areas += counts.areas ?? 0;
  }
  expect(total).toEqual({ buildings: 20, streets: 10, areas: 3 });
});

test('district pages follow the cursor without gaps or repeats', async ({ request }) => {
  const all = await listDistricts(request);
  const first = await listDistricts(request, '?limit=1');
  expect(first.items).toHaveLength(1);
  const second = await listDistricts(request, `?limit=1&cursor=${first.nextCursor}`);
  expect(second.nextCursor).toBeNull();
  expect([...first.items, ...second.items]).toEqual(all.items);
});

test('an unknown city is a 404 problem', async ({ request }) => {
  const res = await request.get(`/api/v1/cities/${UNKNOWN_CITY}/districts`);
  expect(res.status()).toBe(404);
  expect(res.headers()['content-type']).toContain('application/problem+json');
  expect(expectSchema('Problem', await res.json()).code).toBe('NOT_FOUND');
});

for (const path of [
  '/api/v1/cities/not-a-uuid/districts',
  '/api/v1/cities?limit=101',
  '/api/v1/cities?cursor=broken',
]) {
  test(`invalid input is a 400 problem: ${path}`, async ({ request }) => {
    const res = await request.get(path);
    expect(res.status()).toBe(400);
    expect(expectSchema('Problem', await res.json()).code).toBe('VALIDATION_FAILED');
  });
}

test('the correlation ID passes through the gateway', async ({ request }) => {
  const id = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
  const res = await request.get(`/api/v1/cities/${UNKNOWN_CITY}/districts`, {
    headers: { 'x-correlation-id': id },
  });
  expect(res.headers()['x-correlation-id']).toBe(id);
  // The body is written by geo-service, so the ID has reached it.
  expect(expectSchema('Problem', await res.json()).correlationId).toBe(id);
});
