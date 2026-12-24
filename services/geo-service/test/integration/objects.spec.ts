import { afterAll, beforeAll, expect, test } from 'vitest';
import { addCity, addObject, createDatabase, startGeo, type Geo } from './harness.ts';

let geo: Geo;
beforeAll(async () => {
  geo = await startGeo(await createDatabase());
});
afterAll(() => geo.stop());

const search = (cityId: string, q: string) =>
  geo.get(`/objects/search?${new URLSearchParams({ cityId, q }).toString()}`);
const hide = (id: string) =>
  geo.db.query(`UPDATE geo_object SET status = 'HIDDEN' WHERE id = $1`, [id]);

test('AC-14, DF-16: a hidden object says so and is in no list', async () => {
  const city = await addCity(geo.db);
  const hidden = await addObject(geo.db, city, { title: 'вулиця Тиха, 1', x: 0, y: 0 });
  const neighbour = await addObject(geo.db, city, { title: 'вулиця Тиха, 2', x: 30, y: 0 });
  await hide(hidden);

  expect(await geo.get(`/objects/${hidden}`)).toMatchObject({
    status: 200,
    body: { id: hidden, status: 'HIDDEN' },
  });
  expect((await geo.get(`/objects/${hidden}/nearby`)).body).toEqual({ items: [] });
  expect((await geo.get(`/objects/${neighbour}/nearby`)).body).toEqual({ items: [] });
  expect((await search(city.cityId, 'тиха')).body.items).toMatchObject([{ id: neighbour }]);
});

test('AC-14: an unknown object is not found, and an ID that is not one is refused', async () => {
  expect(await geo.get('/objects/00000000-0000-4000-8000-000000000000')).toMatchObject({
    status: 404,
    body: { code: 'NOT_FOUND' },
  });
  expect((await geo.get('/objects/abc')).status).toBe(400);
});

test('a hidden section does not take its street out of the search', async () => {
  const city = await addCity(geo.db);
  const street = { type: 'STREET_SEGMENT', title: 'вулиця Довга' } as const;
  const sections = [
    await addObject(geo.db, city, { ...street, x: 0, y: 0 }),
    await addObject(geo.db, city, { ...street, x: 100, y: 0 }),
  ];
  expect((await search(city.cityId, 'довга')).body.items).toMatchObject([
    { kind: 'STREET', segmentCount: 2 },
  ]);
  await hide(sections.toSorted()[0]!);
  expect((await search(city.cityId, 'довга')).body.items).toMatchObject([
    { kind: 'STREET', segmentCount: 1, id: sections.toSorted()[1] },
  ]);
});

test('AC-16: nothing of a disabled city is public', async () => {
  const city = await addCity(geo.db);
  const house = await addObject(geo.db, city, { title: 'вулиця Тиха, 1', x: 0, y: 0 });
  const section = await addObject(geo.db, city, {
    type: 'STREET_SEGMENT',
    title: 'вулиця Тиха',
    x: 50,
    y: 0,
  });
  const paths = [`/objects/${house}`, `/objects/${section}/segments`, `/objects/${house}/nearby`];
  const statuses = async () => [
    ...(await Promise.all(paths.map(async (path) => (await geo.get(path)).status))),
    (await search(city.cityId, 'тиха')).status,
  ];
  expect(await statuses()).toEqual([200, 200, 200, 200]);
  await geo.db.query(`UPDATE city SET status = 'DISABLED' WHERE id = $1`, [city.cityId]);
  expect(await statuses()).toEqual([404, 404, 404, 404]);
});

test('AC-36: an object with nothing within 100 m has an empty list', async () => {
  const city = await addCity(geo.db);
  const alone = await addObject(geo.db, city, { title: 'вулиця Тиха, 1', x: 0, y: 0 });
  await addObject(geo.db, city, { title: 'вулиця Тиха, 9', x: 115, y: 0 });
  expect((await geo.get(`/objects/${alone}/nearby`)).body).toEqual({ items: [] });
});

test('AC-35: the nearby list has the 20 closest objects, closest first', async () => {
  const city = await addCity(geo.db);
  const centre = await addObject(geo.db, city, { title: 'центр', x: 500, y: 500 });
  const ids: string[] = [];
  for (let i = 1; i <= 22; i++) {
    ids.push(await addObject(geo.db, city, { title: `дім ${i}`, x: 500, y: 500 + 10 + i * 3 }));
  }
  const { items } = (await geo.get(`/objects/${centre}/nearby`)).body as {
    items: { id: string }[];
  };
  expect(items.map(({ id }) => id)).toEqual(ids.slice(0, 20));
});

test('sections are listed from west to east, page by page', async () => {
  const city = await addCity(geo.db);
  const street = { type: 'STREET_SEGMENT', title: 'вулиця Довга' } as const;
  const ids: string[] = [];
  for (const x of [200, 0, 100]) ids.push(await addObject(geo.db, city, { ...street, x, y: 0 }));
  const expected = [ids[1], ids[2], ids[0]];
  const first = (await geo.get(`/objects/${ids[0]}/segments?limit=2`)).body as {
    items: { id: string }[];
    nextCursor: string;
  };
  expect(first.items.map(({ id }) => id)).toEqual(expected.slice(0, 2));
  const second = await geo.get(`/objects/${ids[0]}/segments?limit=2&cursor=${first.nextCursor}`);
  expect(second.body).toMatchObject({ items: [{ id: expected[2] }], nextCursor: null });
  expect((await geo.get(`/objects/${ids[0]}/segments?limit=201`)).status).toBe(400);
});

test('AC-NFR-08: markup in a title comes back as the same text', async () => {
  const city = await addCity(geo.db);
  const id = await addObject(geo.db, city, { title: 'дім', x: 0, y: 0 });
  await geo.db.query('UPDATE geo_object SET title = $2 WHERE id = $1', [
    id,
    { uk: '<b>X</b>', en: '<b>X</b>' },
  ]);
  const { items } = (await search(city.cityId, 'дім')).body as { items: Record<string, unknown>[] };
  expect(items[0]!.title).toEqual({ uk: '<b>X</b>', en: '<b>X</b>' });
  expect(Object.keys(items[0]!).sort()).toEqual(
    [
      ...['bbox', 'detail', 'districtId', 'districtName', 'id', 'kind', 'segmentCount'],
      ...['title', 'type'],
    ].sort(),
  );
  expect(Object.keys((await geo.get(`/objects/${id}`)).body).sort()).toEqual(
    [
      ...['bbox', 'cityId', 'detail', 'districtId', 'districtName', 'id', 'status', 'title'],
      'type',
    ].sort(),
  );
});
