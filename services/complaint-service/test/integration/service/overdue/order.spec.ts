import { afterAll, beforeAll, expect, test } from 'vitest';
import {
  CITY_A,
  controller,
  DISTRICT,
  Harness,
  K,
  platformAdmin,
  portalAdmin,
  staff,
  UNIT,
  type Instance,
} from '../../harness.ts';
import { submittedAt } from '../../overdue-support.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

test('AC-07 PRT-02 SLA-03 D-11: overdue ones come first, the oldest submission before others', async () => {
  const names = new Map<string, string>();
  let minute = 0;
  const submit = async (name: string, resolutionHours: number) => {
    h.catalog.settings = { ...h.catalog.settings, resolutionHours };
    const time = new Date(Date.parse('2026-12-20T10:00:00Z') + 60_000 * minute++);
    names.set(await submittedAt(h, service, time), name);
  };
  for (const [name, hours] of [['N', 336] as const, ['X', 48] as const, ['Y', 24] as const]) {
    await submit(name, hours);
  }
  h.catalog.route(K, DISTRICT, null);
  for (const [name, hours] of [['N2', 336] as const, ['X2', 48] as const, ['Y2', 24] as const]) {
    await submit(name, hours);
  }
  h.catalog.route(K, DISTRICT, UNIT);
  const listed = async (actor: ReturnType<typeof staff>, query = '') => {
    const { status, body } = await service.staffList(actor, query);
    expect(status).toBe(200);
    return body.items.map(({ id }) => names.get(id));
  };
  const [ex1, ctrl, pa, pl] = [staff(), controller(), portalAdmin(), platformAdmin()];
  expect(await listed(pa)).toEqual(['N', 'X', 'Y', 'N2', 'X2', 'Y2']);
  expect(await listed(pa, '?priority=true')).toEqual([]);

  h.clock.set('2026-12-23T10:30:00Z');
  await service.service.markOverdue();
  h.clock.set(null);
  expect(await listed(ex1)).toEqual(['X', 'Y', 'N']);
  const whole = ['X', 'Y', 'X2', 'Y2', 'N', 'N2'];
  expect(await listed(ctrl)).toEqual(whole);
  expect(await listed(pa)).toEqual(whole);
  expect(await listed(pl, `?cityId=${CITY_A}`)).toEqual(whole);
  expect(await listed(pa, '?unrouted=true')).toEqual(['X2', 'Y2', 'N2']);
  expect(await listed(pa, '?priority=true')).toEqual(['X', 'Y', 'X2', 'Y2']);
});
