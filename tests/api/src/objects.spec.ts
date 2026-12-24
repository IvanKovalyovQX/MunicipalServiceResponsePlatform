import { expect, test } from '@playwright/test';
import { EAST, findOne, WEST } from './fixtures/map.ts';
import { expectSchema } from './openapi.ts';

for (const [title, type, district] of [
  ['вулиця Центральна, 4', 'BUILDING', WEST],
  ['вулиця Центральна', 'STREET_SEGMENT', WEST],
  ['Тестовий парк', 'AREA', WEST],
  ['вулиця Центральна, 7-В', 'BUILDING', EAST],
] as const) {
  test(`AC-01 MAP-04: ${title} has a title, type and district`, async ({ request }) => {
    const { id, districtId } = await findOne(request, title, district);
    const res = await request.get(`/api/v1/objects/${id}`);
    expect(res.status()).toBe(200);
    expect(expectSchema('GeoObject', await res.json())).toMatchObject({
      ...{ id, type, districtId, status: 'ACTIVE' },
      ...{ title: { uk: title }, districtName: { uk: district } },
    });
  });
}

test('AC-35 MAP-07: house 6 has its neighbours within 100 m, closest first', async ({
  request,
}) => {
  const house = await findOne(request, 'вулиця Центральна, 6');
  const res = await request.get(`/api/v1/objects/${house.id}/nearby`);
  const { items } = expectSchema('NearbyObjects', await res.json());
  const titles = items.map(({ title }) => title.uk);
  // Two of them touch at the same distance, so their order is not defined.
  expect(titles.slice(0, 2).toSorted()).toEqual([
    'Будівля без адреси (поруч: вулиця Центральна, 6)',
    'вулиця Центральна',
  ]);
  expect(titles.slice(2).toSorted()).toEqual(
    [
      ...['вулиця Західна', 'вулиця Центральна, 3', 'вулиця Центральна, 2 (1 з 2)'],
      ...['Вулиця без назви (поруч: вулиця Центральна, 8)', 'вулиця Центральна, 5'],
      ...['вулиця Центральна', 'вулиця Центральна'],
    ].toSorted(),
  );
  expect(items.map(({ id }) => id)).not.toContain(house.id);
});

test('AC-29: only a street has sections', async ({ request }) => {
  const house = await findOne(request, 'вулиця Центральна, 6');
  expect((await request.get(`/api/v1/objects/${house.id}/segments`)).status()).toBe(404);
});
