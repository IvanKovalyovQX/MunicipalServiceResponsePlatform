import { analyticsRows } from './fixtures/analytics.ts';
import { complaintRows } from './fixtures/complaints.ts';
import { ownCity, type OwnCity } from './fixtures/own-city.ts';
import { CITY_A, signedInResident, unitsOf } from './fixtures/people.ts';
import { member, note, unitNamed, UNKNOWN } from './fixtures/staff-work.ts';
import {
  apply,
  emptyCity,
  fillCity,
  loadDataset,
  NOTHING,
  partsOf,
  publish,
  removeRefused,
  rowOf,
  setClock,
  structureOf,
  submitAndClose,
} from './fixtures/statistics.ts';
import { expect, test } from './fixtures/test.ts';
import { stateOf, UnitComplaints, untilState, untilWritten } from './fixtures/thresholds.ts';
import { Visitor } from './fixtures/visitor.ts';
import { expectSchema } from './openapi.ts';

/** One after another: the clock and the history state belong to the whole service. */
test.describe.configure({ mode: 'serial' });

const PATH = '/staff/analytics/summary';
const NOW = '2026-03-30T12:00:00Z';
const toPath = (query: Record<string, string>) => {
  const text = new URLSearchParams(query).toString();
  return text ? `${PATH}?${text}` : PATH;
};
async function read(person: Visitor, query: Record<string, string> = {}) {
  const response = await person.get(toPath(query), 200);
  return expectSchema('AnalyticsSummary', await response.json());
}

let a: OwnCity;
let b: OwnCity;
let c: OwnCity;
let large: OwnCity;
let complaints: string[];
test.beforeAll(async () => {
  [a, b, c, large] = await Promise.all([
    ...[ownCity('Europe/Kyiv'), ownCity('Europe/London'), ownCity(), ownCity()],
  ] as [Promise<OwnCity>, Promise<OwnCity>, Promise<OwnCity>, Promise<OwnCity>]);
});
test.afterAll(async () => {
  await setClock(null);
  await Promise.all([a, b, c, large].map((city) => city.close()));
});

test('stage2-city-statistics AC-06 (the chain only) ANL-08: a closed complaint is counted within 5 minutes', async ({
  root,
}) => {
  test.setTimeout(420_000);
  const [executor, controller, { visitor }] = await Promise.all([
    member(root, 'EXECUTOR', { units: [await unitNamed('Road')] }),
    member(root, 'CONTROLLER'),
    signedInResident(),
  ]);
  const before = await read(controller.visitor);
  const { id, statuses } = await submitAndClose(visitor, executor, note('Repaired'));
  expect(statuses).toEqual([201, 200, 200]);
  const [stored] = await complaintRows<{ at: Date }>(
    'SELECT closed_at AS at FROM complaint WHERE id = $1',
    [id],
  );
  const closedAt = stored?.at.getTime() ?? Infinity;
  const ask = () => read(controller.visitor, { period: before.period.id });
  // The event may leave complaint-service after a check that is later than the closing.
  const reached = async () => {
    const { current, upToDateAt } = await ask();
    return {
      isLater: Date.parse(upToDateAt ?? '') > closedAt,
      isSubmitted: (current?.submitted ?? 0) > (before.current?.submitted ?? Infinity),
      isClosed: (current?.closed ?? 0) > (before.current?.closed ?? Infinity),
    };
  };
  await expect
    .poll(reached, { timeout: 300_000 })
    .toEqual({ isLater: true, isSubmitted: true, isClosed: true });
  const after = await ask();
  expect(after.cityId).toBe(CITY_A);
  expect(after.isLate).toBe(false);
});

type Row = readonly [number, number, number, number, number, number];
/** Typed from the criterion, which the owner approved. */
const EXPECTED: readonly (readonly [period: string, current: Row, previous: Row])[] = [
  ['2026-01', [3, 3, 1, 1, 0, 6_652_829], [3, 3, 1, 3, 2, 1_425_599]],
  ['2025-Q4', [6, 5, 2, 5, 2, 2_505_599], [1, 1, 0, 0, 1, 4_881_599]],
  ['2025', [10, 9, 3, 7, 3, 10_317_597], [2, 1, 0, 1, 0, 345_600]],
  ['2026-03', [8, 1, 0, 0, 1, 4_320_000], [3, 1, 1, 1, 0, 216_001]],
  ['2026-Q1', [14, 5, 2, 2, 1, 11_188_830], [6, 4, 2, 4, 1, 1_512_000]],
  ['2026', [14, 5, 2, 2, 1, 11_188_830], [3, 2, 1, 1, 0, 2_113_199]],
];

test('stage2-city-statistics AC-01 ANL-01 ANL-02 ANL-03 LIF-11: the figures of the reference dataset', async ({
  root,
}) => {
  test.setTimeout(120_000);
  await setClock(NOW);
  complaints = await loadDataset({ a, b, c });
  for (const [period, current, previous] of EXPECTED) {
    const summary = await read(root, { cityId: a.id, period });
    expect.soft(rowOf(summary.current), period).toEqual(current);
    expect.soft(rowOf(summary.previous), `before ${period}`).toEqual(previous);
    expect.soft(summary.overdueNow, period).toEqual({ active: 10, overdue: 3 });
    expect.soft(summary.timezone).toBe('Europe/Kyiv');
  }
  const [december, january] = [
    await read(root, { cityId: b.id, period: '2025-12' }),
    await read(root, { cityId: b.id, period: '2026-01' }),
  ];
  expect(rowOf(december.current)).toEqual([1, 0, 0, 0, 0, 0]);
  expect(rowOf(january.current)).toEqual([0, 1, 0, 1, 0, 126_000]);
  expect(january).toMatchObject({
    ...{ timezone: 'Europe/London', overdueNow: { active: 0, overdue: 0 } },
  });
  // Its closing is stored, and is not counted.
  const closings = await analyticsRows(
    'SELECT 1 FROM complaint_closing JOIN complaint_fact USING (complaint_id) WHERE city_id = $1',
    [c.id],
  );
  expect(closings).toHaveLength(1);
  const alone = await read(root, { cityId: c.id, period: '2026-01' });
  expect(rowOf(alone.current)).toEqual(NOTHING);
});

test('stage2-city-statistics AC-02 (the answer only) ANL-03: without a period, the present month of the city', async ({
  root,
}) => {
  expect(await read(root, { cityId: a.id })).toMatchObject({
    ...{ cityId: a.id, today: '2026-03-30', firstDay: '2024-02-29' },
    period: { id: '2026-03', from: '2026-03-01', to: '2026-03-30', isUnfinished: true },
    previousPeriod: { id: '2026-02', from: '2026-02-01', to: '2026-02-28' },
  });
});

/** March 2026, from section 5.9 of the dataset. */
const NORTH_ROADS: Row = [1, 0, 0, 0, 0, 0];
const FIELDS = [
  ...['cityId', 'timezone', 'today', 'firstDay', 'period', 'previousPeriod', 'current'],
  ...['previous', 'overdueNow', 'breakdown', 'upToDateAt', 'isLate', 'history'],
].sort();

test('stage2-city-statistics AC-03 (through the gateway only) stage2-statistics-breakdown AC-03 ROLE-01 ROLE-02 ANL-07: each role reads what it may', async ({
  root,
}) => {
  test.setTimeout(120_000);
  const { districts, departments } = await partsOf(a);
  const wish = { cityId: a.id };
  const [executor, controller, portalAdmin, { visitor: resident }, guest] = await Promise.all([
    member(root, 'EXECUTOR', { ...wish, units: (await unitsOf(a.id)).slice(0, 1) }),
    member(root, 'CONTROLLER', wish),
    member(root, 'PORTAL_ADMIN', wish),
    signedInResident(),
    Visitor.open('servicePortal'),
  ]);
  const part = { districtId: districts.North, departmentId: departments.Roads };
  const queries: Record<string, string>[] = [
    ...[{}, { cityId: a.id }, { cityId: b.id }, part, { ...part, cityId: a.id }],
  ];
  const statuses = async (person: Visitor) => {
    const answers = [];
    for (const query of queries) answers.push((await person.get(toPath(query))).status());
    return answers;
  };
  expect(await statuses(guest)).toEqual([401, 401, 401, 401, 401]);
  expect(await statuses(resident)).toEqual([401, 401, 401, 401, 401]);
  expect(await statuses(executor.visitor)).toEqual([403, 403, 403, 403, 403]);
  expect(await statuses(controller.visitor)).toEqual([200, 400, 400, 200, 400]);
  expect(await statuses(portalAdmin.visitor)).toEqual([200, 400, 400, 200, 400]);
  expect(await statuses(root)).toEqual([400, 200, 200, 400, 200]);

  const { departments: known } = await structureOf(a.id);
  const own = [a.id, ...Object.values(districts), ...known.map(({ id }) => id)];
  expect(own).toHaveLength(8);
  for (const query of [{}, part]) {
    const response = await controller.visitor.get(toPath(query), 200);
    expect(response.headers()['cache-control']).toBe('no-store');
    const text = await response.text();
    const summary = expectSchema('AnalyticsSummary', JSON.parse(text));
    expect(summary.cityId).toBe(a.id);
    expect(rowOf(summary.current)).toEqual(query === part ? NORTH_ROADS : EXPECTED[3]?.[1]);
    expect(Object.keys(summary).sort()).toEqual(FIELDS);
    const counts = ['closed', 'onTime', 'rejected', 'reopened', 'resolutionSeconds', 'submitted'];
    expect(Object.keys(summary.current ?? {}).sort()).toEqual(counts);
    const { breakdown } = summary;
    expect(Object.keys(breakdown ?? {}).sort()).toEqual(['alerts', 'departments', 'districts']);
    const rows = [...(breakdown?.districts ?? []), ...(breakdown?.departments ?? [])];
    expect(rows).toHaveLength(8);
    for (const row of rows) {
      expect(Object.keys(row).sort()).toEqual(['current', 'id', 'isActive', 'name', 'overdueNow']);
      expect(Object.keys(row.current).sort()).toEqual(counts);
      expect(Object.keys(row.overdueNow).sort()).toEqual(['active', 'overdue']);
    }
    // The city, its districts and its departments: no complaint, person or unit.
    const ids = text.match(/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/g);
    expect(new Set(ids)).toEqual(new Set(own));
  }
  expect(complaints.length).toBeGreaterThan(25);
});

test('stage2-city-statistics AC-04 (a running service only) D-2: refused periods and cities', async ({
  root,
}) => {
  const ofA = `${PATH}?cityId=${a.id}`;
  for (const [path, status, code] of [
    ...['2026-13', '2026-Q5', '26-03', '', '2026-01&period=2026-02', '2026-04', '2027'].map(
      (period) => [`${ofA}&period=${period}`, 400, 'VALIDATION_FAILED'] as const,
    ),
    [`${ofA}&from=2026-01-01`, 400, 'VALIDATION_FAILED'],
    [`${PATH}?cityId=abc`, 400, 'VALIDATION_FAILED'],
    [`${PATH}?cityId=${UNKNOWN}`, 404, 'NOT_FOUND'],
  ] as const) {
    const response = await root.get(path);
    expect(response.status(), path).toBe(status);
    expect(await response.json(), path).toMatchObject({ code });
  }
  const old = await read(root, { cityId: a.id, period: '2000-01' });
  expect(rowOf(old.current)).toEqual(NOTHING);
  expect(rowOf(old.previous)).toEqual(NOTHING);
});

test('stage2-city-statistics AC-NFR-01, stage2-statistics-breakdown AC-NFR-01, stage2-threshold-state AC-NFR-01 NFR-04: a year of 100,000 complaints is read in time', async ({
  root,
}) => {
  test.setTimeout(240_000);
  await setClock(null);
  try {
    const { districts, departments, unit } = await partsOf(large);
    await fillCity(large.id);
    // Nothing of this city is overdue, so only a whole check makes this unit normal.
    const probe = unit(departments.Roads, districts.North);
    const setProbe = () =>
      analyticsRows(
        `INSERT INTO threshold_state VALUES ($1, $2, true, to_timestamp(0))
         ON CONFLICT (unit_id) DO UPDATE SET is_exceeded = true, changed_at = to_timestamp(0)`,
        [probe, large.id],
      );
    await setProbe();
    // The clock has jumped: until the queue was seen empty again nothing is judged.
    await untilState(probe, false);
    const query = { cityId: large.id, period: '2026' };
    const part = { ...query, districtId: districts.North, departmentId: departments.Roads };
    const { current, previous } = await read(root, query);
    expect((current?.submitted ?? 0) + (previous?.submitted ?? 0)).toBeGreaterThan(95_000);
    expect(current?.closed).toBeGreaterThan(35_000);
    const [stored] = await analyticsRows<{ closings: number; units: number }>(
      `SELECT count(*)::int AS closings, count(DISTINCT c.unit_id)::int AS units
       FROM complaint_closing c JOIN complaint_fact f USING (complaint_id) WHERE f.city_id = $1`,
      [large.id],
    );
    expect(stored).toEqual({ closings: 80_000, units: 10 });
    const ofPart = (await read(root, part)).current;
    expect(ofPart?.submitted).toBeGreaterThan(3_000);
    expect(ofPart?.closed).toBeGreaterThan(3_000);
    expect(ofPart?.closed).toBeLessThan(current?.closed ?? 0);
    for (const [name, asked] of [
      ['the whole city', query],
      ['a district and a department', part],
    ] as const) {
      await setProbe();
      const begun = performance.now();
      do {
        const times: number[] = [];
        const statuses = new Set<number>();
        const reader = async () => {
          for (let count = 0; count < 20; count++) {
            const start = performance.now();
            statuses.add((await root.get(toPath(asked))).status());
            times.push(performance.now() - start);
          }
        };
        await Promise.all(Array.from({ length: 5 }, reader));
        expect([...statuses], name).toEqual([200]);
        expect(times, name).toHaveLength(100);
        times.sort((one, other) => one - other);
        const description = `${name}: ${Math.round(times[94] ?? 0)}`;
        test.info().annotations.push({ type: '95 of 100 in ms', description });
        expect(times[94], name).toBeLessThan(500);
      } while (performance.now() - begun < 10_000);
      expect((await stateOf(probe))?.is_exceeded, `a check ran beside ${name}`).toBe(false);
    }
  } finally {
    await analyticsRows('DELETE FROM threshold_state WHERE city_id = $1', [large.id]);
    await emptyCity(large.id);
  }
});

test('stage2-city-statistics AC-07 (before a reading only) D-1: no figures until the history was read', async ({
  root,
}) => {
  const query = { cityId: a.id, period: '2026-01' };
  expect(await read(root, query)).toMatchObject({ history: 'COMPLETE' });
  const [state] = await analyticsRows<{ at: string }>(
    'SELECT last_read_at::text AS at FROM history_state',
  );
  expect(state?.at).toEqual(expect.any(String));
  await analyticsRows('UPDATE history_state SET last_read_at = NULL');
  try {
    expect(await read(root, query)).toMatchObject({
      ...{ history: 'PREPARING', firstDay: null, current: null, previous: null, overdueNow: null },
      breakdown: null,
    });
    // stage2-statistics-breakdown 5.2: a wrong part is refused all the same.
    await root.get(toPath({ ...query, districtId: UNKNOWN }), 400);
  } finally {
    await analyticsRows('UPDATE history_state SET last_read_at = $1::timestamptz', [state?.at]);
  }
  expect(await read(root, query)).toMatchObject({ history: 'COMPLETE' });
});

// The last one: the mark stays until the service starts again, in `analytics-outage.spec.ts`.
test('stage2-city-statistics AC-07 (c) D-1 stage2-threshold-state AC-04 (incomplete) D-05: a refused message marks the figures incomplete, and units are still judged', async ({
  root,
}) => {
  const query = { cityId: a.id, period: '2026-01' };
  expect(await read(root, query)).toMatchObject({ history: 'COMPLETE' });
  const unreadable = { note: 'Not an event' };
  await publish(unreadable);
  await expect
    .poll(async () => (await read(root, query)).history, { timeout: 30_000 })
    .toBe('INCOMPLETE');
  expect(rowOf((await read(root, query)).current)).toEqual(EXPECTED[0]?.[1]);
  await removeRefused(unreadable);

  const { districts, departments, unit } = await partsOf(c);
  const unitId = unit(departments.Roads, districts.North);
  const complaints = new UnitComplaints({ cityId: c.id, districtId: districts.North, unitId });
  // The other reason to be incomplete: a reading of the history that has left out an event.
  const [state] = await analyticsRows<{ at: string }>(
    'SELECT completed_at::text AS at FROM history_state',
  );
  expect(state?.at).toEqual(expect.any(String));
  await analyticsRows('UPDATE history_state SET completed_at = NULL');
  try {
    await apply(complaints.add(1));
    await apply([complaints.overdue(0)]);
    await untilWritten(unitId, 1);
    expect((await read(root, { cityId: c.id })).history).toBe('INCOMPLETE');
  } finally {
    await analyticsRows('UPDATE history_state SET completed_at = $1::timestamptz', [state?.at]);
  }
});
