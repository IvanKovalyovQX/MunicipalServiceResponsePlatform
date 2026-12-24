import { expect, test } from '@playwright/test';
import { EAST, findOne, search, SECOND_CITY, TEST_CITY, WEST } from './fixtures/map.ts';
import { expectSchema } from './openapi.ts';

const HOUSE_4 = 'вулиця Центральна, 4';

for (const query of [
  HOUSE_4,
  'центральна 4',
  '4 Центральна вулиця',
  'ВУЛ. ЦЕНТРАЛЬНА 4',
  'вул Центр 4',
  'Tsentralna st 4',
]) {
  test(`AC-21 AC-22 MAP-06: "${query}" finds the house first`, async ({ request }) => {
    const { items } = await search(request, query);
    expect(items[0]).toMatchObject({
      kind: 'OBJECT',
      type: 'BUILDING',
      title: { uk: HOUSE_4, en: 'Tsentralna Street, 4' },
      districtName: { uk: WEST, en: 'West District' },
    });
  });
}

for (const query of [
  "Мар'яна Ґудзя",
  'Мар’яна Гудзя',
  'Марʼяна',
  'маряна гудзя',
  'Гудзя Мар’яна вул.',
  'mariana gudzia',
  'стара ярмаркова',
]) {
  test(`AC-23 MAP-06: "${query}" finds one street`, async ({ request }) => {
    const { items } = await search(request, query);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      kind: 'STREET',
      title: { uk: 'вулиця Мар’яна Ґудзя' },
      districtName: { uk: EAST },
      segmentCount: 2,
    });
    expect(JSON.stringify(items)).not.toContain('Ярмаркова');
  });
}

for (const [query, title] of [
  ['центральна 7в', 'вулиця Центральна, 7-В'],
  ['центральна 7-В', 'вулиця Центральна, 7-В'],
  ['Tsentralna 7-v', 'вулиця Центральна, 7-В'],
  ['центральна 12/2', 'вулиця Центральна, 12/2'],
] as const) {
  test(`AC-24 MAP-06: "${query}" finds one house`, async ({ request }) => {
    expect((await search(request, query)).items.map((item) => item.title.uk)).toEqual([title]);
  });
}

for (const query of ['Ценральна', 'проспект Центральна']) {
  test(`AC-25 MAP-06: "${query}" finds nothing`, async ({ request }) => {
    expect((await search(request, query)).items).toEqual([]);
  });
}

test('AC-27 MAP-06: results come in pages and in a useful order', async ({ request }) => {
  const pages: Awaited<ReturnType<typeof search>>[] = [];
  let cursor: string | null = null;
  do {
    pages.push(await search(request, 'центральна', { limit: 10, ...(cursor ? { cursor } : {}) }));
    cursor = pages.at(-1)!.nextCursor;
  } while (cursor);
  expect(pages.map(({ items }) => items.length)).toEqual([10, 10, 5]);

  const items = pages.flatMap((page) => page.items);
  expect(new Set(items.map(({ id }) => id)).size).toBe(25);
  expect(
    items
      .slice(0, 2)
      .map(({ kind, title, districtName, segmentCount }) => [
        ...[kind, title.uk, districtName.uk, segmentCount],
      ]),
  ).toEqual([
    ['STREET', 'вулиця Центральна', WEST, 2],
    ['STREET', 'вулиця Центральна', EAST, 2],
  ]);
  const generated = items.map(({ title }) => title.uk.includes(' без '));
  expect(generated).toEqual([...Array<boolean>(21).fill(false), ...Array<boolean>(4).fill(true)]);
  const numbers = items
    .map(({ title }) => /^вулиця Центральна, (\S+)/.exec(title.uk)?.[1])
    .filter((number) => number !== undefined);
  expect(numbers).toEqual([
    ...['1', '1', '2', '2', '3', '4', '5', '6', '7', '7-В', '8', '12/2'],
    ...['41', '44', '45', '46', '47', '48'],
  ]);
});

test('AC-28 MAP-06: the exact house number comes first', async ({ request }) => {
  const titles = async (query: string) =>
    (await search(request, query)).items.map((item) => [item.title.uk, item.districtName.uk]);
  expect(await titles('центральна 4')).toEqual([
    [HOUSE_4, WEST],
    ...['41', '44', '45', '46', '47', '48'].map((number) => [`вулиця Центральна, ${number}`, EAST]),
    ['Будівля без адреси (поруч: вулиця Центральна, 46)', EAST],
  ]);
  // Equal numbers are in the order of their districts.
  expect(await titles('центральна 1')).toEqual([
    ['вулиця Центральна, 1', WEST],
    ['вулиця Центральна, 1', EAST],
    ['вулиця Центральна, 12/2', EAST],
  ]);
});

test('AC-29 MAP-06: a street lists its sections in the district', async ({ request }) => {
  const street = await findOne(request, 'вулиця Центральна', EAST);
  const res = await request.get(`/api/v1/objects/${street.id}/segments`);
  const { items } = expectSchema('GeoObjectPage', await res.json());
  expect(items.map(({ districtName }) => districtName.uk)).toEqual([EAST, EAST]);
  expect(items.map(({ detail }) => detail?.uk)).toEqual([
    'перехрестя: вулиця Мар’яна Ґудзя, поруч: вулиця Центральна, 44',
    'перехрестя: вулиця Мар’яна Ґудзя, поруч: вулиця Центральна, 46',
  ]);
  const [west, south, east, north] = street.bbox;
  for (const { bbox } of items) {
    expect(bbox[0] >= west && bbox[1] >= south && bbox[2] <= east && bbox[3] <= north).toBe(true);
  }
});

test('AC-30 DF-15: a street with one section says so', async ({ request }) => {
  const { items } = await search(request, 'zakhidna');
  expect(items).toHaveLength(1);
  expect(items[0]).toMatchObject({ kind: 'STREET', segmentCount: 1 });
});

test('AC-33 MAP-06: results belong to the chosen city', async ({ request }) => {
  const ids = async (cityId: string) =>
    (await search(request, 'центральна 4', { cityId })).items.map(({ id }) => id);
  const [first, second] = [await ids(TEST_CITY), await ids(SECOND_CITY)];
  expect(second).toHaveLength(8);
  expect(second.filter((id) => first.includes(id))).toEqual([]);
  const res = await request.get(`/api/v1/objects/${second[0]}`);
  expect(expectSchema('GeoObject', await res.json()).cityId).toBe(SECOND_CITY);
});

for (const title of [
  'Будівля без адреси (поруч: вулиця Центральна, 6)',
  'Building without an address (near Tsentralna Street, 46)',
  'Територія без назви (поруч: вулиця Центральна, 7)',
  'Вулиця без назви (поруч: вулиця Центральна, 8)',
  'вулиця Центральна, 2 (1 з 2)',
  'Tsentralna Street, 2 (2 of 2)',
]) {
  test(`AC-17 AC-19 AC-NFR-05 MAP-07: "${title}" is found by its title`, async ({ request }) => {
    const { items } = await search(request, title);
    expect(items.flatMap((item) => [item.title.uk, item.title.en])).toContain(title);
  });
}
