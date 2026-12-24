import { expect, test } from '@playwright/test';
import { requestSearch, search, TEST_CITY } from './fixtures/map.ts';
import { expectSchema } from './openapi.ts';

const url = (query: string) => `/api/v1/objects/search?cityId=${TEST_CITY}&${query}`;
const words = (count: number) =>
  encodeURIComponent(Array.from({ length: count }, () => 'слово').join(' '));
const letters = (count: number) => encodeURIComponent('ц'.repeat(count));

for (const [name, path] of [
  ['2 characters', url(`q=${letters(2)}`)],
  ['151 characters', url(`q=${letters(151)}`)],
  ['21 words', url(`q=${words(21)}`)],
  ['limit 0', url(`q=${letters(3)}&limit=0`)],
  ['limit 51', url(`q=${letters(3)}&limit=51`)],
  ['a malformed cursor', url(`q=${letters(3)}&cursor=broken`)],
  ['two queries', url(`q=${letters(3)}&q=${letters(3)}`)],
  ['a NUL byte', url(`q=${letters(3)}%00`)],
  ['no query', url('')],
  ['a malformed city ID', `/api/v1/objects/search?cityId=abc&q=${letters(3)}`],
  ['a malformed object ID', '/api/v1/objects/abc'],
] as const) {
  test(`AC-NFR-07 MAP-06: ${name} is a 400 problem`, async ({ request }) => {
    const res = await request.get(path);
    expect(res.status()).toBe(400);
    expect(res.headers()['content-type']).toContain('application/problem+json');
    expect(expectSchema('Problem', await res.json()).code).toBe('VALIDATION_FAILED');
  });
}

for (const [name, query] of [
  ['3 characters', `q=${letters(3)}`],
  ['150 characters', `q=${letters(150)}`],
  ['20 words', `q=${words(20)}`],
  ['limit 1', `q=${letters(3)}&limit=1`],
  ['limit 50', `q=${letters(3)}&limit=50`],
] as const) {
  test(`AC-NFR-07 MAP-06: ${name} is accepted`, async ({ request }) => {
    expect((await request.get(url(query))).status()).toBe(200);
  });
}

test('AC-NFR-07: an unknown city is a 404 problem', async ({ request }) => {
  const cityId = '00000000-0000-4000-8000-000000000000';
  const res = await requestSearch(request, 'центральна', { cityId });
  expect(res.status()).toBe(404);
});

for (const query of [
  '%%%',
  '___',
  'a&b!(c):*',
  "'; DROP TABLE geo_object; --",
  '<img src=x onerror=alert(1)>',
  '\\\\:* | !!',
]) {
  test(`AC-NFR-08 MAP-06: "${query}" is only text`, async ({ request }) => {
    const res = await requestSearch(request, query, { limit: 50 });
    expect([200, 400]).toContain(res.status());
    if (res.status() === 200) {
      expect(expectSchema('ObjectSearchPage', await res.json()).items).toEqual([]);
    }
    expect((await search(request, 'центральна')).items).toHaveLength(25);
  });
}
