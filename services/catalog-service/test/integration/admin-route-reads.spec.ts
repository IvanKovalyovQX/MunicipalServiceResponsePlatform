import type { AdminCategoryRouting, AdminRoutingRule, AdminUnit } from '@msrp/contracts';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { Admin, refusalOf, text, unitsIn } from './admin-support.ts';
import { A, B, cities, EAST, Harness, north, NORTH, WEST, west, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
let pl: Admin;
beforeEach(async () => {
  h = await Harness.create();
  service = await h.instance();
  await h.sync(service);
  pl = new Admin(h, service.url);
});
afterEach(() => h.close());

const UNKNOWN = 'aaaaaaaa-0000-4000-8000-00000000dead';
const allRouting = async () =>
  (await pl.routing(A, '?limit=100')).body.items as AdminCategoryRouting[];
const withNorth = async () => {
  const [first, ...others] = cities();
  if (!first) throw new Error('No city');
  h.geo.cities = [{ ...first, districts: [...first.districts, north()] }, ...others];
  await h.sync(service);
};
/** The pages of two, one after another. */
async function walk<T>(read: 'routing' | 'units'): Promise<T[]> {
  const all: T[] = [];
  let query = '?limit=2';
  for (;;) {
    const { status, body } = await pl[read](A, query);
    expect(status).toBe(200);
    all.push(...(body.items as T[]));
    if (body.nextCursor === null) return all;
    query = `?limit=2&cursor=${body.nextCursor as string}`;
  }
}

test('stage1-admin-routes AC-02 D-16: every category and every unit once, over all pages', async () => {
  const roads = await pl.see('Road surfacing');
  await pl.changed(roads, { enabled: false });
  const green = await pl.addedDepartment();
  const closed = await pl.addedDepartment(text('Служба парків', 'Parks service'));
  const closedUnit = (await unitsIn(h, closed.id))['West District'] ?? '';
  h.geo.cities = [{ id: A, districts: [west()] }, ...cities().slice(1)];
  await h.sync(service);
  const cursor = Buffer.from(closedUnit).toString('base64url');
  const following = (await pl.units(A, `?limit=100&cursor=${cursor}`)).body.items as AdminUnit[];
  expect((await pl.deleteDepartment(closed.id, 1)).status).toBe(204);

  const listed = (await pl.list(A, '?limit=100')).body.items as AdminCategoryRouting[];
  const routing = await walk<AdminCategoryRouting>('routing');
  expect(routing.map(({ id, name, enabled }) => ({ id, name, enabled }))).toEqual(
    listed.map(({ id, name, enabled }) => ({ id, name, enabled })),
  );
  expect(routing.map(({ rules }) => rules.map(({ district }) => district.id))).toEqual(
    listed.map(() => [WEST, EAST]),
  );
  const shown = routing.find(({ id }) => id === roads.id);
  const units = await unitsIn(h, roads.departmentId);
  const departmentName = text('Дорожня служба', 'Road service');
  const unitOf = (districtId: string, district: ReturnType<typeof text>, active: boolean) => ({
    district: { id: districtId, name: district, active },
    unit: {
      ...{ id: units[district.en], departmentId: roads.departmentId, departmentName },
      ...{ districtId, districtName: district, active },
    },
  });
  expect(shown).toEqual({
    ...{ id: roads.id, name: roads.name, enabled: false, departmentId: roads.departmentId },
    rules: [
      unitOf(WEST, text('Західний район', 'West District'), true),
      unitOf(EAST, text('Східний район', 'East District'), false),
    ],
  });

  // Six departments in two districts, in the order of the departments. None of the deleted one.
  const order = (await pl.departments()).body.items as { id: string }[];
  expect(order.at(-1)?.id).toBe(green.id);
  const choices = await walk<AdminUnit>('units');
  expect(choices.map(({ districtId, departmentId }) => [districtId, departmentId])).toEqual(
    [WEST, EAST].flatMap((district) => order.map(({ id }) => [district, id])),
  );
  expect(new Set(choices.map(({ id }) => id)).size).toBe(12);
  // The unit of a deleted department still marks its place.
  expect((await pl.units(A, `?limit=100&cursor=${cursor}`)).body.items).toEqual(
    following.filter(({ departmentId }) => departmentId !== closed.id),
  );
});

test('stage1-admin-routes AC-02 spec 5.2: refused reads, and no answer is stored', async () => {
  const strange = Buffer.from(UNKNOWN).toString('base64url');
  for (const read of ['routing', 'units'] as const) {
    expect((await pl[read]()).cacheControl).toBe('no-store');
    expect(refusalOf(await pl[read](UNKNOWN))).toEqual([404, 'NOT_FOUND']);
    expect(refusalOf(await pl[read](A, `?cursor=${strange}`)).slice(0, 2)).toEqual([
      ...[400, 'VALIDATION_FAILED'],
    ]);
  }
  h.geo.cities = cities().slice(1);
  await h.sync(service);
  for (const read of ['routing', 'units'] as const) {
    expect(refusalOf(await pl[read]())).toEqual([404, 'NOT_FOUND']);
  }
});

/** A shown district without a unit that works. */
const isMissing = ({ district, unit }: AdminRoutingRule) => district.active && !unit?.active;

test('stage1-admin-routes AC-06 LIF-02 R-3: a route is missing exactly when a complaint would get no unit', async () => {
  await withNorth();
  const add = (uk: string, en: string) => pl.added(text(uk, en));
  const [none, disabled, closed, hidden, shown, foreign, ordinary, bare] = [
    await add('Без маршруту', 'No row'),
    await add('Вимкнена', 'Disabled'),
    await add('Закрита', 'Closed'),
    await add('Прихований', 'Hidden unit'),
    await add('Інший район', 'Other district'),
    await add('Інше місто', 'Other city'),
    await add('Звичайна', 'Ordinary'),
    await add('Без рядка', 'Bare'),
  ];
  await pl.routed(none.id, WEST, null);
  await pl.routed(disabled.id, WEST, null);
  await pl.changed(disabled, { enabled: false });
  await pl.routed(bare.id, NORTH, null);
  const green = await pl.addedDepartment();
  const byHand = (categoryId: string, unitId: string | undefined) =>
    h.rows('UPDATE routing_rule SET unit_id = $3 WHERE category_id = $1 AND district_id = $2', [
      ...[categoryId, WEST, unitId],
    ]);
  const roads = await unitsIn(h, ordinary.departmentId);
  const greens = await unitsIn(h, green.id);
  const [other] = await h.rows<{ id: string }>(
    `SELECT u.id FROM unit u JOIN district d ON d.id = u.district_id WHERE d.city_id = $1 LIMIT 1`,
    [B],
  );
  expect((await pl.deleteDepartment(green.id, 1)).status).toBe(204);
  await byHand(closed.id, greens['West District']);
  await byHand(hidden.id, roads['North District']);
  await byHand(shown.id, roads['East District']);
  await byHand(foreign.id, other?.id);
  // North is hidden again, with and without a row.
  h.geo.cities = cities();
  await h.sync(service);

  const routing = await allRouting();
  expect(routing).toHaveLength(13);
  for (const { id, name, rules } of routing) {
    expect(rules).toHaveLength(3);
    for (const rule of rules) {
      const { body } = await service.rules(id, rule.district.id);
      const what = `${name.en}, ${rule.district.name.en}`;
      expect(body.district === null, what).toBe(!rule.district.active);
      if (!rule.district.active) continue;
      expect(body.unitId, what).toBe(rule.unit?.active ? rule.unit.id : null);
    }
  }
  // Written out, so that two equally wrong queries fail too.
  const missing = routing.flatMap(({ name, rules }) =>
    rules.filter(isMissing).map(({ district }) => [name.en, district.id]),
  );
  expect(missing).toEqual(
    ['No row', 'Disabled', 'Closed', 'Hidden unit', 'Other city'].map((name) => [name, WEST]),
  );
});
