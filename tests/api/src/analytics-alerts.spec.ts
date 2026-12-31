import { randomUUID } from 'node:crypto';
import type { AnalyticsAlert, AnalyticsSummary } from '@msrp/contracts';
import { ownCity, type OwnCity } from './fixtures/own-city.ts';
import { rootVisitor, signedInResident, unitsOf } from './fixtures/people.ts';
import { member } from './fixtures/staff-work.ts';
import {
  apply,
  created,
  event,
  loadDataset,
  partsOf,
  setClock,
  structureOf,
  type Parts,
} from './fixtures/statistics.ts';
import { expect, test } from './fixtures/test.ts';
import { Visitor } from './fixtures/visitor.ts';
import { expectSchema } from './openapi.ts';

/** One after another: the clock belongs to the whole service, and AC-03 changes city A at the end. */
test.describe.configure({ mode: 'serial' });

/**
 * A structure is remembered for 5 minutes of this clock, so it only goes forward here: what was
 * read at a later time would not age.
 */
const START = Date.parse('2026-03-30T12:00:00Z');
const later = (minutes: number) => setClock(new Date(START + minutes * 60_000).toISOString());
type Query = Record<string, string>;
const toPath = (query: Query) =>
  `/staff/analytics/summary?${new URLSearchParams(query).toString()}`;
async function read(person: Visitor, query: Query): Promise<AnalyticsSummary> {
  const response = await person.get(toPath(query), 200);
  return expectSchema('AnalyticsSummary', await response.json());
}
/** The answer has no order. */
const sorted = (alerts: readonly AnalyticsAlert[] = []) =>
  alerts.toSorted((one, other) => one.active - other.active);
const alertsOf = ({ breakdown }: AnalyticsSummary) => sorted(breakdown?.alerts);

let admin: Visitor;
let a: OwnCity;
let b: OwnCity;
let c: OwnCity;
let parts: Parts;
let partsOfB: Parts;
const change = (unitId: string, seenPercent: number, percent: number) =>
  admin.call('PUT', `/admin/units/${unitId}/overdue-threshold`, { seenPercent, percent }, 200);
const southRoads = ({ unit, departments, districts }: Parts) =>
  unit(departments.Roads, districts.South);

test.beforeAll(async () => {
  test.setTimeout(120_000);
  [admin, a, b, c] = await Promise.all([
    ...([rootVisitor('adminPanel'), ownCity(), ownCity(), ownCity()] as const),
  ]);
  await later(0);
  await loadDataset({ a, b, c });
  [parts, partsOfB] = await Promise.all([partsOf(a), partsOf(b)]);
  // City B has an alert of its own, with another threshold.
  const unitId = southRoads(partsOfB);
  await change(unitId, 20, 99);
  const place = { cityId: b.id, districtId: partsOfB.districts.South, unitId };
  const complaintId = randomUUID();
  await apply([created(place, complaintId)]);
  await apply([
    event('complaint.overdue.v1', '2026-02-10T09:00:00.000Z', {
      ...{ ...place, complaintId, version: 2, dueAt: '2026-02-09T09:00:00.000Z' },
      slaStartedAt: '2026-01-10T09:00:00.000Z',
    }),
  ]);
});
test.afterAll(async () => {
  await setClock(null);
  await Promise.all([a, b, c].map((city) => city.close()));
});

/** Typed from the criterion: 1 of 2, and 1 of 4 although the whole department has 1 of 5. */
const lightingInNorth = (): AnalyticsAlert => ({
  ...{ districtId: parts.districts.North, departmentId: parts.departments.Lighting },
  ...{ active: 2, overdue: 1, thresholdPercent: 20 },
});
const roadsInSouth = (thresholdPercent = 20): AnalyticsAlert => ({
  ...{ districtId: parts.districts.South, departmentId: parts.departments.Roads },
  ...{ active: 4, overdue: 1, thresholdPercent },
});

test('stage2-overdue-alert AC-04 ANL-05 D-03: neither a period nor a filter changes the alerts', async ({
  root,
}) => {
  const { North } = parts.districts;
  const { Roads, Parks } = parts.departments;
  const filters: Query[] = [
    ...[{}, { districtId: North }, { departmentId: Parks }, { departmentId: 'none' }],
    { districtId: North, departmentId: Roads },
  ];
  const seen = new Set<string>();
  for (const period of ['2026-01', '2025-Q4', '2026']) {
    for (const filter of filters) {
      const summary = await read(root, { cityId: a.id, period, ...filter });
      const at = `${period} ${JSON.stringify(filter)}`;
      expect.soft(alertsOf(summary), at).toEqual([lightingInNorth(), roadsInSouth()]);
      seen.add(JSON.stringify([summary.current, summary.overdueNow]));
    }
  }
  // The figures did change, so the choices were used.
  expect(seen.size).toBeGreaterThan(10);
});

test('stage2-overdue-alert AC-05 ROLE-01 ROLE-02 ANL-07: who reads the alerts, of which city, and only their fields', async ({
  root,
}) => {
  test.setTimeout(120_000);
  const wish = { cityId: a.id };
  const [executor, controller, portalAdmin, { visitor: resident }, guest] = await Promise.all([
    member(root, 'EXECUTOR', { ...wish, units: (await unitsOf(a.id)).slice(0, 1) }),
    member(root, 'CONTROLLER', wish),
    member(root, 'PORTAL_ADMIN', wish),
    signedInResident(),
    Visitor.open('servicePortal'),
  ]);
  await guest.get(toPath({}), 401);
  await resident.get(toPath({}), 401);
  await executor.visitor.get(toPath({}), 403);
  const refused = await controller.visitor.get(toPath({ cityId: b.id }), 400);
  expect(await refused.json()).toMatchObject({ code: 'VALIDATION_FAILED' });

  // There is something in the other city that could be shown by mistake.
  expect(alertsOf(await read(root, { cityId: b.id }))).toEqual([
    {
      ...{ districtId: partsOfB.districts.South, departmentId: partsOfB.departments.Roads },
      ...{ active: 1, overdue: 1, thresholdPercent: 99 },
    },
  ]);

  const { districts, departments } = await structureOf(a.id);
  const own = [a.id, ...[...districts, ...departments].map(({ id }) => id)];
  expect(own).toHaveLength(8);
  for (const [person, query] of [
    ...([[controller.visitor, {}] as const, [portalAdmin.visitor, {}] as const] as const),
    [root, { cityId: a.id }] as const,
  ]) {
    const text = await (await person.get(toPath(query), 200)).text();
    const summary = expectSchema('AnalyticsSummary', JSON.parse(text));
    expect(summary.cityId).toBe(a.id);
    expect(alertsOf(summary)).toEqual([lightingInNorth(), roadsInSouth()]);
    const { breakdown } = summary;
    expect(Object.keys(breakdown ?? {}).sort()).toEqual(['alerts', 'departments', 'districts']);
    for (const alert of breakdown?.alerts ?? []) {
      expect(Object.keys(alert).sort()).toEqual([
        ...['active', 'departmentId', 'districtId', 'overdue', 'thresholdPercent'],
      ]);
    }
    const ids = text.match(/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/g);
    expect(new Set(ids)).toEqual(new Set(own));
  }
});

test('stage2-overdue-alert AC-03 AC-06 (a changed threshold only) ANL-05 D-01 D-07: each unit by its own threshold', async ({
  root,
}) => {
  const { visitor } = await member(root, 'CONTROLLER', { cityId: a.id });
  const first = await read(visitor, {});
  expect(alertsOf(first)).toEqual([lightingInNorth(), roadsInSouth()]);
  const roads = first.breakdown?.departments.find(({ id }) => id === parts.departments.Roads);
  expect(roads?.overdueNow).toEqual({ active: 5, overdue: 1 });

  await change(southRoads(parts), 20, 24);
  await later(6);
  expect(alertsOf(await read(visitor, {}))).toEqual([lightingInNorth(), roadsInSouth(24)]);
  await change(southRoads(parts), 24, 25);
  await later(12);
  expect(alertsOf(await read(visitor, {}))).toEqual([lightingInNorth()]);

  // The internal read gives every unit its stored threshold.
  const { units } = await structureOf(a.id);
  expect(units).toHaveLength(10);
  for (const { id, overdueThresholdPercent } of units) {
    expect(overdueThresholdPercent).toBe(id === southRoads(parts) ? 25 : 20);
  }
});
