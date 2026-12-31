import { readFileSync } from 'node:fs';
import { NOTIFICATION_THRESHOLDS_QUEUE } from '@msrp/contracts/events';
import type { AnalyticsSummary } from '@msrp/contracts';
import { LOGS, THRESHOLD_EVENTS, url } from '../stack/env.ts';
import { analyticsRows } from './fixtures/analytics.ts';
import { ownCity, type OwnCity } from './fixtures/own-city.ts';
import { rootVisitor } from './fixtures/people.ts';
import { apply, partsOf, type Parts } from './fixtures/statistics.ts';
import { expect, test } from './fixtures/test.ts';
import {
  exceededIn,
  expectSent,
  receiversOf,
  stateOf,
  UnitComplaints,
  untilState,
  untilWritten,
  writtenFor,
} from './fixtures/thresholds.ts';
import type { Visitor } from './fixtures/visitor.ts';

/**
 * One after another: the last test makes every check fail for a while. A check that changes nothing
 * leaves no trace, so "no event" is said only after a later change of the same city was noticed.
 */
test.describe.configure({ mode: 'serial', timeout: 180_000 });

let admin: Visitor;
let city: OwnCity;
let emptied: OwnCity;
let parts: Parts;
let partsOfEmptied: Parts;
type Department = keyof Parts['departments'];
type District = keyof Parts['districts'];
const complaintsOf = (
  [department, district]: readonly [Department, District],
  { id: cityId }: OwnCity = city,
  { departments, districts, unit }: Parts = parts,
) => {
  const districtId = districts[district];
  return new UnitComplaints({
    ...{ cityId, districtId, unitId: unit(departments[department], districtId) },
  });
};
const change = (unitId: string, seenPercent: number, percent: number) =>
  admin.call('PUT', `/admin/units/${unitId}/overdue-threshold`, { seenPercent, percent }, 200);
/** The log of the service. Each line is JSON. */
const logged = () =>
  readFileSync(new URL('analytics-service.log', LOGS), 'utf8')
    .split('\n')
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line) as Record<string, unknown>);

test.beforeAll(async () => {
  [admin, city, emptied] = await Promise.all([rootVisitor('adminPanel'), ownCity(), ownCity()]);
  [parts, partsOfEmptied] = await Promise.all([partsOf(city), partsOf(emptied)]);
});
test.afterAll(() => Promise.all([city.close(), emptied.close()]));

test('stage2-threshold-state AC-01 ANL-05 D-02 D-10: one event when a unit goes above, and none while it stays above', async () => {
  const u = complaintsOf(['Roads', 'North']);
  const { unitId } = u.place;
  const first = complaintsOf(['Roads', 'South']);
  await apply(u.add(5));
  await apply([u.overdue(0)]);
  await apply(first.add(1));
  await apply([first.overdue(0)]);
  await untilState(first.place.unitId, true);
  // 1 of 5 is exactly the threshold.
  expect(await stateOf(unitId)).toBeUndefined();
  expect(await writtenFor(unitId)).toEqual([]);

  await apply([u.closed(1)]);
  await untilState(unitId, true);
  const state = await stateOf(unitId);
  expect(state).toEqual({
    ...{ unit_id: unitId, city_id: city.id, is_exceeded: true },
    changed_at: expect.any(Date) as Date,
  });
  await apply([u.overdue(2)]);
  const second = complaintsOf(['Lighting', 'South']);
  await apply(second.add(1));
  await apply([second.overdue(0)]);
  await untilState(second.place.unitId, true);
  expect(await writtenFor(unitId)).toHaveLength(1);
  expect(await stateOf(unitId)).toEqual(state);
  await expectSent(city.id);
});

test('stage2-threshold-state AC-02 AC-05 (the emptied city) AC-08 (what leaves the service) stage2-threshold-email AC-08 D-03 D-09 D-13: normal again without an event, above again with a new one', async () => {
  const v = complaintsOf(['Lighting', 'North']);
  const { unitId, districtId } = v.place;
  const last = complaintsOf(['Roads', 'North'], emptied, partsOfEmptied);
  await apply([...v.add(4), ...last.add(1)]);
  await apply([v.overdue(0), last.overdue(0)]);
  await Promise.all([untilState(unitId, true), untilState(last.place.unitId, true)]);
  const before = await stateOf(unitId);

  await apply([v.closed(0), last.closed(0)]);
  await Promise.all([untilState(unitId, false), untilState(last.place.unitId, false)]);
  const normal = await stateOf(unitId);
  expect(normal?.changed_at.getTime()).toBeGreaterThan(before?.changed_at.getTime() ?? Infinity);
  expect(await writtenFor(unitId)).toHaveLength(1);
  expect(await writtenFor(last.place.unitId)).toHaveLength(1);
  const data = {
    ...{ cityId: city.id, districtId, departmentId: parts.departments.Lighting, unitId },
    ...{ active: 4, overdue: 1, thresholdPercent: 20 },
  };
  await expectSent(city.id);
  const ofUnit = async () =>
    (await exceededIn(city.id)).filter((event) => event.data.unitId === unitId);
  const [event] = await ofUnit();
  expect(event?.data).toEqual(data);
  expect(event?.occurredAt).toBe(before?.changed_at.toISOString());

  const line = { service: 'analytics-service', level: 'info', cityId: city.id, unitId };
  expect(logged().filter((it) => it.unitId === unitId)).toEqual([
    {
      ...{ ...line, message: 'a unit is above its overdue threshold' },
      ...{ active: 4, overdue: 1, thresholdPercent: 20 },
    },
    {
      ...{ ...line, message: 'a unit is no longer above its overdue threshold' },
      ...{ active: 3, overdue: 0, thresholdPercent: 20 },
    },
  ]);

  await apply([v.overdue(1)]);
  await untilWritten(unitId, 2);
  await expectSent(city.id);
  const both = await ofUnit();
  expect(new Set(both.map(({ eventId }) => eventId)).size).toBe(2);
  expect(both.map((it) => it.data.active).sort()).toEqual([3, 4]);
  // The queue of the emails, and that of these tests.
  const receivers = await receiversOf('threshold.exceeded.v1');
  expect(receivers.sort()).toEqual([THRESHOLD_EVENTS, NOTIFICATION_THRESHOLDS_QUEUE.name].sort());
});

test('stage2-threshold-state AC-03 (a changed threshold) D-04 D-07: a threshold ends and starts an alert like a share', async () => {
  const w = complaintsOf(['Parks', 'North']);
  const { unitId } = w.place;
  await apply(w.add(4));
  await apply([w.overdue(0)]);
  await untilState(unitId, true);
  await change(unitId, 20, 25);
  await untilState(unitId, false);
  expect(await writtenFor(unitId)).toHaveLength(1);
  await change(unitId, 25, 24);
  await untilState(unitId, true);
  const written = await writtenFor(unitId);
  expect(written.map(({ payload }) => payload.thresholdPercent)).toEqual([20, 24]);
  await expectSent(city.id);
});

test('stage2-threshold-state AC-09 (b) NFR-06: a check that fails every time stops nothing else', async ({
  root,
}) => {
  const x = complaintsOf(['Parks', 'South']);
  const { unitId } = x.place;
  const failures = () =>
    logged().filter(
      ({ level, message }) =>
        level === 'error' && message === 'the overdue thresholds could not be checked',
    ).length;
  const before = failures();
  await analyticsRows('ALTER TABLE threshold_state RENAME TO threshold_state_away');
  try {
    await expect.poll(failures, { timeout: 40_000 }).toBeGreaterThanOrEqual(before + 2);
    await apply(x.add(1));
    await apply([x.overdue(0)]);
    const path = `/staff/analytics/summary?cityId=${city.id}`;
    const summary = (await (await root.get(path, 200)).json()) as AnalyticsSummary;
    expect(summary.breakdown?.alerts).toContainEqual({
      ...{ districtId: x.place.districtId, departmentId: parts.departments.Parks },
      ...{ active: 1, overdue: 1, thresholdPercent: 20 },
    });
    expect((await fetch(`${url('analytics')}/health/ready`)).status).toBe(200);
    expect(await writtenFor(unitId)).toEqual([]);
  } finally {
    await analyticsRows('ALTER TABLE threshold_state_away RENAME TO threshold_state');
  }
  await untilWritten(unitId, 1);
});
