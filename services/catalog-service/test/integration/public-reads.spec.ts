import { afterEach, beforeEach, expect, test } from 'vitest';
import { A, cities, east, Harness, ids, names, TOKENS, type Instance } from './harness.ts';

const UNKNOWN = '00000000-0000-4000-8000-000000000000';
let h: Harness;
let service: Instance;
beforeEach(async () => {
  h = await Harness.create();
  service = await h.instance();
  await h.sync(service);
});
afterEach(() => h.close());

async function walk(
  read: (query: string) => ReturnType<Instance['get']>,
  between: (page: number) => Promise<unknown> = () => Promise.resolve(),
) {
  const found: unknown[] = [];
  let cursor: unknown = null;
  for (let page = 1; page < 50; page += 1) {
    const reply = await read(`?limit=1${cursor === null ? '' : `&cursor=${cursor as string}`}`);
    expect(reply.status).toBe(200);
    found.push(...ids(reply));
    cursor = reply.body.nextCursor;
    if (cursor === null) return found;
    await between(page);
  }
  throw new Error('The walk does not end');
}

test('AC-04 ADM-07 CMP-02: disabled categories stay in the list with a mark', async () => {
  const before = await service.categories();
  expect(names(before)).toEqual([
    'Благоустрій',
    'Проблеми з водопостачанням і трубами',
    'Проблеми з електрикою',
    'Дорожнє покриття',
    'Ремонтні роботи',
  ]);
  for (const item of before.body.items ?? []) {
    expect(Object.keys(item).sort()).toEqual(['enabled', 'examples', 'id', 'name']);
    expect(item.enabled).toBe(true);
  }
  await h.sql.query(
    `UPDATE category SET status = 'DISABLED' WHERE city_id = $1 AND code = 'road'`,
    [A],
  );
  const expected = before.body.items?.map((item, index) => ({ ...item, enabled: index !== 3 }));
  expect((await service.categories()).body.items).toEqual(expected);
});

test('AC-03 AC-05 DF-14: pages of one give the whole list in the same order', async () => {
  expect(await walk((query) => service.units(A, query))).toEqual(ids(await service.units()));
  expect(await walk((query) => service.categories(A, query))).toEqual(
    ids(await service.categories()),
  );
});

test('AC-05 DF-14: a district that turns inactive during a walk neither repeats nor ends it', async () => {
  const [first = [], second = []] = [
    ids(await service.units()).slice(0, 5),
    ids(await service.units()).slice(5),
  ];
  const hideWest = async (page: number) => {
    if (page !== 2) return;
    h.geo.cities = [{ id: A, districts: [east()] }, ...cities().slice(1)];
    await h.sync(service);
  };
  expect(await walk((query) => service.units(A, query), hideWest)).toEqual([
    ...first.slice(0, 2),
    ...second,
  ]);
});

test('AC-05 ADM-06: bad input is refused', async () => {
  const wellFormed = Buffer.from(UNKNOWN).toString('base64url');
  const [unitOfB] = ids(await service.units('bbbbbbbb-0000-4000-8000-000000000002'));
  const foreign = Buffer.from(String(unitOfB)).toString('base64url');
  for (const read of [service.units, service.categories]) {
    expect((await read(UNKNOWN)).status).toBe(404);
    expect((await read('abc')).status).toBe(400);
    for (const query of [
      ...['limit=0', 'limit=1000', 'cursor=abc', 'cursor=', 'cursor=a&cursor=b'],
      ...[`cursor=${wellFormed}`, `cursor=${foreign}`],
    ]) {
      const reply = await read(A, `?${query}`);
      expect([reply.status, reply.body.code], query).toEqual([400, 'VALIDATION_FAILED']);
    }
  }
});

test('AC-NFR-02 ROLE-02: each credential opens only its own routes', async () => {
  const routes = [
    [`/api/v1/cities/${A}/units`, TOKENS.gateway],
    [`/api/v1/cities/${A}/categories`, TOKENS.gateway],
    [`/internal/cities/${A}/units`, TOKENS.identity],
  ] as const;
  for (const [path, own] of routes) {
    for (const token of [null, '', 'guess', TOKENS.gateway, TOKENS.identity]) {
      expect((await service.get(path, token)).status, `${path} ${token}`).toBe(
        token === own ? 200 : 401,
      );
    }
  }
});

test('the internal list has every unit with its state and nothing else', async () => {
  const { body } = await service.allUnits();
  expect(Object.keys(body)).toEqual(['items']);
  expect(body.items?.[0]).toEqual({
    id: ids(await service.units())[0],
    districtId: cities()[0]?.districts[0]?.id,
    name: { uk: 'Служба благоустрою, Західний район', en: 'Public amenities, West District' },
    active: true,
  });
  expect((await service.allUnits(UNKNOWN)).status).toBe(404);
});
