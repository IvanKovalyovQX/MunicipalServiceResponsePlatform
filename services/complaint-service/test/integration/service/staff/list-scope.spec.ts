import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  CITY_B,
  controller,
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
  UNIT_B,
  UNIT_E,
  type Instance,
} from '../../harness.ts';

let h: Harness;
let service: Instance;
let ids: Record<'u1' | 'u2' | 'u3' | 'unrouted' | 'b', string>;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  const farObject = h.geo.addObject(OTHER_DISTRICT);
  const make = (over: object) => h.complaint(service, resident(), over);
  const [u1, u2] = [await make({}), await make({ categoryId: KE })];
  const u3 = await make({ objectId: farObject });
  const b = await make({ objectId: OB, categoryId: KB });
  h.catalog.route(K, DISTRICT, null);
  ids = { u1, u2, u3, b, unrouted: await make({}) };
  h.catalog.route(K, DISTRICT, UNIT);
});
afterAll(() => h.end());

const listed = async (...args: Parameters<Instance['staffList']>) => {
  const { status, body } = await service.staffList(...args);
  expect(status).toBe(200);
  return body.items.map(({ id }) => id).sort();
};

test('AC-06 PRT-01: everybody sees their units, their city or everything', async () => {
  const { u1, u2, u3, unrouted, b } = ids;
  const cityA = [u1, u2, u3, unrouted].sort();
  expect(await listed(staff())).toEqual([u1]);
  expect(await listed(staff({ unitIds: [UNIT, UNIT_2] }))).toEqual([u1, u3].sort());
  expect(await listed(controller())).toEqual(cityA);
  expect(await listed(portalAdmin())).toEqual(cityA);
  expect(await listed(platformAdmin())).toEqual([...cityA, b].sort());
  expect(await listed(staff({ cityId: CITY_B, unitIds: [UNIT_B] }))).toEqual([b]);
  // A unit of another city gives nothing, whatever the assertion says.
  expect(await listed(staff({ cityId: CITY_B, unitIds: [UNIT] }))).toEqual([]);
  expect(await listed(staff({ unitIds: [] }))).toEqual([]);
});

test('AC-10 LIF-02: "Unrouted" holds what has no unit', async () => {
  for (const actor of [portalAdmin(), controller(), platformAdmin()]) {
    expect(await listed(actor, '?unrouted=true')).toEqual([ids.unrouted]);
  }
  expect(await listed(portalAdmin({ cityId: CITY_B }), '?unrouted=true')).toEqual([]);
  const routed = await listed(portalAdmin(), '?unrouted=false');
  expect(routed).toContain(ids.unrouted);
});

test('spec 4.5: the units that a person can filter by', async () => {
  const units = async (...args: Parameters<Instance['staffUnits']>) => {
    const { status, body } = await service.staffUnits(...args);
    return status === 200 ? body.items.map(({ id }) => id) : status;
  };
  const all = [UNIT, UNIT_E, UNIT_2];
  h.catalog.units.set(UNIT_E, { ...h.catalog.units.get(UNIT_E)!, active: false });
  expect(await units(staff({ unitIds: [UNIT_E] }))).toEqual([UNIT_E]);
  expect(await units(controller())).toEqual(all);
  expect(await units(portalAdmin())).toEqual(all);
  expect(await units(platformAdmin(), `?cityId=${CITY_B}`)).toEqual([UNIT_B]);
  expect(await units(platformAdmin(), `?cityId=${K}`)).toEqual([]);
  expect(await units(platformAdmin())).toBe(400);
  expect(await units(controller(), `?cityId=${CITY_B}`)).toBe(400);
  expect(await units(controller(), '?limit=1')).toBe(400);
  h.catalog.mode = 'fails';
  expect(await units(controller())).toBe(502);
  h.catalog.mode = 'answers';
});
