import { afterAll, beforeAll, expect, test } from 'vitest';
import { DISTRICT, CITY_A, Harness, K, resident, UNIT, type Instance } from '../harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.end());

const HOUR = 3_600_000;
const saved = async (id: string) => {
  const [row] = await h.rows<{ unit_id: string | null; due_at: Date; created_at: Date }>(
    'SELECT unit_id, due_at, created_at FROM complaint WHERE id = $1',
    [id],
  );
  if (!row) throw new Error('Not saved');
  return { unitId: row.unit_id, hours: (row.due_at.getTime() - row.created_at.getTime()) / HOUR };
};
const eventOf = async (id: string) =>
  (await h.events()).filter(({ payload }) => payload.complaintId === id);

test('AC-10 LIF-02 OI-06: with a route to its unit, without one unrouted', async () => {
  const routed = await h.complaint(service, resident());
  h.catalog.route(K, DISTRICT, null);
  const unrouted = await h.complaint(service, resident());
  h.catalog.route(K, DISTRICT, UNIT);
  for (const [complaintId, unitId] of [
    [routed, UNIT],
    [unrouted, null],
  ] as const) {
    expect((await saved(complaintId)).unitId).toBe(unitId);
    const payload = { complaintId, cityId: CITY_A, districtId: DISTRICT, categoryId: K, unitId };
    expect(await eventOf(complaintId)).toMatchObject([{ type: 'complaint.created.v1', payload }]);
    expect(Object.keys((await eventOf(complaintId))[0]?.payload ?? {})).toHaveLength(5);
  }
});

test('AC-11 SLA-05 invariant 9: the deadline follows the setting of the moment', async () => {
  const earlier = await h.complaint(service, resident());
  h.catalog.settings.resolutionHours = 48;
  const later = await h.complaint(service, resident());
  h.catalog.settings.resolutionHours = 336;
  expect((await saved(later)).hours).toBe(48);
  expect((await saved(earlier)).hours).toBe(336);
});
