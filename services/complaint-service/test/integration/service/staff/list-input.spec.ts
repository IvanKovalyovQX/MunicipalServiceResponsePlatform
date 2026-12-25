import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  CITY_A,
  DISTRICT,
  Harness,
  K,
  platformAdmin,
  portalAdmin,
  resident,
  staff,
  UNIT,
  UNIT_E,
  type Instance,
} from '../../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  await h.complaint(service, resident());
});
afterAll(() => h.end());

test.each([
  ...['wanted=1', 'status=DONE', 'status=open', 'from=2026-12-22&to=2026-12-21', 'limit=101'],
  ...['limit=0', 'limit=x', 'from=2026-02-30', 'to=yesterday', 'priority=1', 'mine=', 'unitId=abc'],
  ...['cursor=abc', 'status=OPEN&status=CLOSED', `unrouted=true&unitId=${UNIT}`],
  `cityId=${CITY_A}`,
])('AC-09 PRT-01: PA-A gets 400 for "%s"', async (query) => {
  const { status, body } = await service.staffList(portalAdmin(), `?${query}`);
  expect([status, body]).toMatchObject([400, { code: 'VALIDATION_FAILED' }]);
});

test.each([
  ...[`districtId=${DISTRICT}`, `categoryId=${K}`, `unitId=${UNIT}`],
  ...['from=2026-12-21', 'to=2026-12-21'],
])('AC-09 DF-05: PL gets 400 for "%s" without a city', async (query) => {
  expect((await service.staffList(platformAdmin(), `?${query}`)).status).toBe(400);
  const inCity = await service.staffList(platformAdmin(), `?${query}&cityId=${CITY_A}`);
  expect(inCity.status).toBe(200);
});

test('AC-09 ROLE-01: filters that a role does not have are refused', async () => {
  expect((await service.staffList(staff(), '?unrouted=true')).status).toBe(403);
  expect((await service.staffList(portalAdmin(), '?mine=true')).status).toBe(403);
  expect((await service.staffList(platformAdmin(), '?mine=true')).status).toBe(403);
});

test('AC-09 ROLE-03: the unit of somebody else gives an empty list', async () => {
  const ex1 = staff();
  expect((await service.staffList(ex1, `?unitId=${UNIT}`)).body.items).toHaveLength(1);
  const { status, body } = await service.staffList(ex1, `?unitId=${UNIT_E}`);
  expect([status, body.items]).toEqual([200, []]);
});
