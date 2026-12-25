import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  CITY_A,
  CITY_B,
  DISTRICT,
  Harness,
  K,
  KB,
  KE,
  OB,
  OTHER_DISTRICT,
  platformAdmin,
  portalAdmin,
  resident,
  staff,
  UNIT,
  UNIT_2,
  UNIT_E,
  type Instance,
} from '../../harness.ts';

let h: Harness;
let service: Instance;
const ex1 = staff();
const ex2 = staff();
let ids: Record<
  'late' | 'early' | 'mine' | 'theirs' | 'electric' | 'far' | 'closed' | 'rejected' | 'tokyo',
  string
>;
beforeAll(async () => {
  h = await Harness.create();
  h.geo.cities = h.geo.cities.map((city) =>
    city.id === CITY_B ? { ...city, timezone: 'Asia/Tokyo' } : city,
  );
  service = await h.instance();
  const farObject = h.geo.addObject(OTHER_DISTRICT);
  const make = (over: object = {}) => h.complaint(service, resident(), over);
  // An hour after midnight on 22 December in Tokyo.
  h.clock.set('2026-12-21T16:00:00Z');
  const tokyo = await make({ objectId: OB, categoryId: KB });
  // Kyiv is two hours ahead of UTC in winter.
  h.clock.set('2026-12-21T21:30:00Z');
  const late = await make();
  h.clock.set('2026-12-21T22:30:00Z');
  const early = await make();
  h.clock.set('2026-12-23T10:00:00Z');
  const [mine, theirs] = [await h.taken(service, ex1), await h.taken(service, ex2)];
  const [electric, far] = [await make({ categoryId: KE }), await make({ objectId: farObject })];
  const [closed, rejected] = [await make(), await make()];
  h.clock.set(null);
  await h.close(closed);
  await h.reject(rejected);
  await h.rows('UPDATE complaint SET is_priority = true WHERE id = $1', [electric]);
  ids = { late, early, mine, theirs, electric, far, closed, rejected, tokyo };
});
afterAll(() => h.end());

const names = async (...args: Parameters<Instance['staffList']>) => {
  const { status, body } = await service.staffList(...args);
  expect(status, args[1]).toBe(200);
  const known = Object.entries(ids);
  return body.items.map(({ id }) => known.find(([, it]) => it === id)?.[0]).sort();
};

const active = ['early', 'electric', 'far', 'late', 'mine', 'theirs'];
test.each([
  ['', active],
  ['status=active', active],
  ['status=OPEN', ['early', 'electric', 'far', 'late']],
  ['status=IN_PROGRESS', ['mine', 'theirs']],
  ['status=CLOSED', ['closed']],
  ['status=REJECTED', ['rejected']],
  [`categoryId=${KE}`, ['electric']],
  [`categoryId=${KE.toUpperCase()}`, ['electric']],
  [`districtId=${OTHER_DISTRICT}`, ['far']],
  [`unitId=${UNIT_E}`, ['electric']],
  [`unitId=${UNIT_2}`, ['far']],
  ['priority=true', ['electric']],
  ['priority=false', active.filter((it) => it !== 'electric')],
  ['from=2026-12-21&to=2026-12-21', ['late']],
  ['from=2026-12-22&to=2026-12-22', ['early']],
  ['to=2026-12-22', ['early', 'late']],
  ['from=2026-12-22', ['early', 'electric', 'far', 'mine', 'theirs']],
  ['from=2026-12-22&status=CLOSED', ['closed']],
  [`categoryId=${K}&districtId=${DISTRICT}&status=IN_PROGRESS`, ['mine', 'theirs']],
  [`categoryId=${KE}&priority=false`, []],
])('AC-08 PRT-01: PA-A filters by "%s"', async (query, expected) => {
  expect(await names(portalAdmin(), `?${query}`)).toEqual(expected);
});

test('AC-08 PRT-01: "mine" is what this executor works on', async () => {
  expect(await names(ex1, '?mine=true')).toEqual(['mine']);
  expect(await names(ex2, '?mine=true')).toEqual(['theirs']);
  expect(await names(ex1, '?mine=true&status=OPEN')).toEqual([]);
  expect(await names(ex1, '?mine=false')).toEqual(['early', 'late', 'mine', 'theirs']);
});

test('DF-05 AC-08: a platform admin filters by the days of the chosen city', async () => {
  const query = `cityId=${CITY_A}&from=2026-12-21&to=2026-12-21`;
  expect(await names(platformAdmin(), `?${query}`)).toEqual(['late']);
  expect(await names(platformAdmin(), `?cityId=${CITY_B}`)).toEqual(['tokyo']);
  const dayInB = (day: string) => names(platformAdmin(), `?cityId=${CITY_B}&from=${day}&to=${day}`);
  expect(await dayInB('2026-12-22')).toEqual(['tokyo']);
  expect(await dayInB('2026-12-21')).toEqual([]);
});

test('spec 4.5: an entry says whose it is, and names nobody', async () => {
  const { items } = (await service.staffList(ex1)).body;
  const assigned = Object.fromEntries(items.map(({ id, assigned: it }) => [id, it]));
  expect(assigned).toEqual({
    ...{ [ids.mine]: 'ME', [ids.theirs]: 'OTHER' },
    ...{ [ids.late]: 'NONE', [ids.early]: 'NONE' },
  });
  expect(JSON.stringify(items)).not.toContain(ex2.accountId);
  const name = { uk: 'Дороги, захід', en: 'Roads, west' };
  expect(items[0]?.unit).toEqual({ id: UNIT, name, active: true });
});
