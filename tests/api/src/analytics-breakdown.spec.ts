import { randomUUID } from 'node:crypto';
import type { AdminDepartment, AnalyticsPart, AnalyticsSummary } from '@msrp/contracts';
import {
  EVENTS,
  OVERDUE_NOW,
  PAIR_FIGURES,
  SCOPE_FIGURES,
  type FigureRow,
  type Scope,
} from 'analytics-service/test-dataset';
import { stackEnv } from '../stack/env.ts';
import { ownCity, showDistrict, type OwnCity } from './fixtures/own-city.ts';
import { rootVisitor } from './fixtures/people.ts';
import { inCatalog, member, UNKNOWN } from './fixtures/staff-work.ts';
import {
  apply,
  askStructure,
  loadDataset,
  NOTHING,
  partsOf,
  rowOf,
  setClock,
  structureOf,
  type Parts,
} from './fixtures/statistics.ts';
import { expect, test } from './fixtures/test.ts';
import type { Visitor } from './fixtures/visitor.ts';
import { expectSchema } from './openapi.ts';

/** One after another: the clock belongs to the whole service. */
test.describe.configure({ mode: 'serial' });

const PATH = '/staff/analytics/summary';
/**
 * The clock goes back to it, so what the service remembers of a city does not age any more: a
 * catalog is changed before the first reading of its city.
 */
const NOW = '2026-03-30T12:00:00Z';
type Query = Record<string, string>;
const toPath = (query: Query) => `${PATH}?${new URLSearchParams(query).toString()}`;
async function read(person: Visitor, query: Query): Promise<AnalyticsSummary> {
  const response = await person.get(toPath(query), 200);
  return expectSchema('AnalyticsSummary', await response.json());
}

let a: OwnCity;
let b: OwnCity;
let c: OwnCity;
let moved: OwnCity;
let changed: OwnCity;
let parts: Parts;
test.beforeAll(async () => {
  test.setTimeout(120_000);
  [a, b, c, moved, changed] = await Promise.all([
    ...([ownCity('Europe/Kyiv'), ownCity('Europe/London'), ownCity('Europe/Kyiv')] as const),
    ...([ownCity('Europe/Kyiv'), ownCity('Europe/Kyiv')] as const),
  ]);
  await setClock(NOW);
  await loadDataset({ a, b, c });
  parts = await partsOf(a);
});
test.afterAll(async () => {
  await setClock(null);
  await Promise.all([a, b, c, moved, changed].map((city) => city.close()));
});

const NAMES = ['North', 'South', 'Roads', 'Lighting', 'Parks', 'No department'] as const;
const DISTRICTS = ['North', 'South'] as const;
const DEPARTMENTS = ['Roads', 'Lighting', 'Parks', 'No department'] as const;
/** The filter that means a scope of the dataset. */
function filterOf(scope: Scope): Query {
  if (scope === 'North' || scope === 'South') return { districtId: parts.districts[scope] };
  return { departmentId: scope === 'No department' ? 'none' : parts.departments[scope] };
}
const idOf = (scope: Scope) => Object.values(filterOf(scope))[0];
const listOf = ({ breakdown }: AnalyticsSummary, scope: Scope) =>
  (scope === 'North' || scope === 'South' ? breakdown?.districts : breakdown?.departments) ?? [];
const find = (summary: AnalyticsSummary, scope: Scope) =>
  listOf(summary, scope).find(({ id }) => id === idOf(scope));
const lateOf = (scope: string) => {
  const [overdue, active] = OVERDUE_NOW.get(scope) ?? [0, 0];
  return { active, overdue };
};
const figure = (rows: ReadonlyMap<string, FigureRow> | undefined, name: string): FigureRow => {
  const row = rows?.get(name);
  if (!row) throw new Error(`No ${name}`);
  return row;
};
/** Each period, and the titles in the dataset of it and of the one before. */
const PERIODS = [
  ['2026-01', 'January 2026', 'December 2025'],
  ['2025-Q4', 'Q4 2025', 'Q3 2025'],
  ['2025', 'Year 2025', 'Year 2024'],
  ['2026-03', 'March 2026', 'February 2026'],
  ['2026-Q1', 'Q1 2026 and year 2026', 'First 89 days of Q4 2025'],
  ['2026', 'Q1 2026 and year 2026', 'First 89 days of 2025'],
] as const;

test('stage2-statistics-breakdown AC-01 ANL-01 ANL-02 ANL-03 S2-2: districts and departments of the reference dataset', async ({
  root,
}) => {
  test.setTimeout(120_000);
  for (const [period, title, before] of PERIODS) {
    const whole = await read(root, { cityId: a.id, period });
    expect(whole.breakdown?.districts).toHaveLength(2);
    // Five of the city, and "No department".
    expect(whole.breakdown?.departments).toHaveLength(6);
    const named = NAMES.map(idOf);
    for (const row of whole.breakdown?.departments.filter(({ id }) => !named.includes(id)) ?? []) {
      expect.soft(rowOf(row.current), period).toEqual(NOTHING);
    }
    for (const scope of NAMES) {
      const row = find(whole, scope);
      const at = `${scope}, ${period}`;
      expect.soft(rowOf(row?.current ?? null), at).toEqual(figure(SCOPE_FIGURES[scope], title));
      expect.soft(row?.overdueNow, at).toEqual(lateOf(scope));
      const own = await read(root, { cityId: a.id, period, ...filterOf(scope) });
      expect.soft(rowOf(own.current), at).toEqual(figure(SCOPE_FIGURES[scope], title));
      expect
        .soft(rowOf(own.previous), `before ${at}`)
        .toEqual(figure(SCOPE_FIGURES[scope], before));
      expect.soft(own.overdueNow, at).toEqual(lateOf(scope));
    }
  }
  // Typed from the criterion.
  const lighting = { cityId: a.id, period: '2026-Q1', ...filterOf('Lighting') };
  expect(rowOf((await read(root, lighting)).current)).toEqual([6, 3, 0, 1, 1, 9_374_401]);
  const other = await read(root, { cityId: b.id, period: '2026-01' });
  expect(other.breakdown?.districts.map(({ id }) => id).sort()).toEqual(
    b.places.map(({ districtId }) => districtId).sort(),
  );
});

/** Every count of a list together, with what is active and overdue. */
const totalOf = (rows: readonly AnalyticsPart[]) =>
  rows
    .map(({ current, overdueNow }) => [
      ...[current.submitted, current.closed, current.rejected, current.onTime, current.reopened],
      ...[overdueNow.active, overdueNow.overdue],
    ])
    .reduce((sum, row) => sum.map((value, index) => value + (row[index] ?? 0)));
const wholeOf = (summary: AnalyticsSummary) => {
  const { current, overdueNow } = summary;
  if (!current || !overdueNow) throw new Error('No figures');
  return totalOf([{ id: '', name: null, isActive: null, current, overdueNow }]);
};

test('stage2-statistics-breakdown AC-02 (the dataset only) ANL-01 D-2 D-3: both filters and "No department"', async ({
  root,
}) => {
  test.setTimeout(120_000);
  for (const [period, title] of [
    ['2026-01', 'Pairs in January 2026'],
    ['2026-03', 'Pairs in March 2026'],
  ] as const) {
    const rows = PAIR_FIGURES.get(title.replace('Pairs in ', ''));
    for (const district of DISTRICTS) {
      for (const department of DEPARTMENTS) {
        const pair = `${district}, ${department}`;
        const query = { cityId: a.id, period };
        const [both, ofDistrict, ofDepartment] = await Promise.all([
          read(root, { ...query, ...filterOf(district), ...filterOf(department) }),
          read(root, { ...query, ...filterOf(district) }),
          read(root, { ...query, ...filterOf(department) }),
        ]);
        // A pair without a row in the document has nothing.
        const expected = rows?.get(pair) ?? NOTHING;
        expect.soft(rowOf(both.current), `${pair} ${period}`).toEqual(expected);
        expect.soft(both.overdueNow, `${pair} ${period}`).toEqual(lateOf(pair));
        // The same pair as a row under one filter.
        for (const row of [find(ofDistrict, department), find(ofDepartment, district)]) {
          expect.soft(rowOf(row?.current ?? null), `row ${pair} ${period}`).toEqual(expected);
          expect.soft(row?.overdueNow, `row ${pair} ${period}`).toEqual(lateOf(pair));
        }
        // Each list is what the other filter leaves, taken apart.
        for (const answer of [both, ofDistrict]) {
          expect.soft(totalOf(listOf(answer, 'Roads')), pair).toEqual(wholeOf(ofDistrict));
        }
        for (const answer of [both, ofDepartment]) {
          expect.soft(totalOf(listOf(answer, 'North')), pair).toEqual(wholeOf(ofDepartment));
        }
      }
    }
    const whole = await read(root, { cityId: a.id, period });
    for (const scope of ['North', 'Roads'] as const) {
      expect(totalOf(listOf(whole, scope))).toEqual(wholeOf(whole));
    }
  }
  // Typed from the criterion.
  const none = (period: string) => read(root, { cityId: a.id, period, departmentId: 'none' });
  expect(rowOf((await none('2025-Q4')).current)).toEqual([1, 0, 1, 0, 0, 0]);
  expect(rowOf((await none('2026-01')).previous)).toEqual([1, 0, 1, 0, 0, 0]);
  const march = await none('2026-03');
  expect(rowOf(march.current)).toEqual([1, 0, 0, 0, 0, 0]);
  expect(march.overdueNow).toEqual({ active: 1, overdue: 1 });
  const southLighting = { ...filterOf('South'), ...filterOf('Lighting') };
  const pair = await read(root, { cityId: a.id, period: '2026-03', ...southLighting });
  expect(rowOf(pair.current)).toEqual([1, 1, 0, 0, 1, 4_320_000]);
  expect(pair.overdueNow).toEqual({ active: 2, overdue: 0 });
});

const [TEMPLATE] = EVENTS.filter(({ type }) => type === 'complaint.created.v1');
interface Place {
  readonly cityId: string;
  readonly districtId: string;
  readonly unitId: string | null;
}
const event = (type: string, occurredAt: string, data: object) => ({
  ...{ ...TEMPLATE, type, occurredAt, eventId: randomUUID(), correlationId: randomUUID() },
  data: { categoryId: randomUUID(), ...data },
});
const created = (place: Place, complaintId: string = randomUUID()) =>
  event('complaint.created.v1', '2026-01-10T09:00:00.000Z', { ...place, complaintId });

test('stage2-statistics-breakdown AC-02 (one more complaint only) LIF-08: a complaint sent on to another district', async ({
  root,
}) => {
  const { districts, departments, unit } = await partsOf(moved);
  const complaintId = randomUUID();
  const from = { cityId: moved.id, districtId: districts.North, unitId: null };
  const unitId = unit(departments.Lighting, districts.South);
  const to = { cityId: moved.id, districtId: districts.South, unitId, version: 2, complaintId };
  await apply([created(from, complaintId)]);
  await apply([event('complaint.transferred.v1', '2026-01-12T09:00:00.000Z', to)]);
  const of = (district: 'North' | 'South') =>
    read(root, {
      ...{ cityId: moved.id, period: '2026-01', districtId: districts[district] },
      departmentId: departments.Lighting,
    });
  const [north, south] = [await of('North'), await of('South')];
  expect(north.current?.submitted).toBe(1);
  expect(north.overdueNow?.active).toBe(0);
  expect(south.current?.submitted).toBe(0);
  expect(south.overdueNow?.active).toBe(1);
});

test('stage2-statistics-breakdown AC-04 A-1 A-5: refused districts and departments', async ({
  root,
}) => {
  const { visitor } = await member(root, 'CONTROLLER', { cityId: a.id });
  const foreign = await partsOf(b);
  const refusal = async (query: string) => {
    const response = await visitor.get(`${PATH}?${query}`, 400);
    const problem = (await response.json()) as { code: string; errors: { field: string }[] };
    expect(problem.code, query).toBe('VALIDATION_FAILED');
    return problem.errors.map(({ field }) => field).sort();
  };
  const north = parts.districts.North;
  const roads = parts.departments.Roads;
  const twice = (name: string, id: string) => `${name}=${id}&${name}=${id}`;
  for (const query of [
    ...['districtId=abc', 'districtId=', 'districtId=none', twice('districtId', north)],
    ...[`districtId=${foreign.districts.North}`, `districtId=${randomUUID()}`],
  ]) {
    expect(await refusal(query), query).toEqual(['districtId']);
  }
  for (const query of [
    ...['departmentId=unknown', 'departmentId=abc', twice('departmentId', roads)],
    ...[`departmentId=${foreign.departments.Roads}`, `departmentId=${randomUUID()}`],
  ]) {
    expect(await refusal(query), query).toEqual(['departmentId']);
  }
  const both = `districtId=${randomUUID()}&departmentId=${randomUUID()}`;
  expect(await refusal(both)).toEqual(['departmentId', 'districtId']);
  expect(await refusal(`districtId=${randomUUID()}&period=2026-04`)).toEqual(['period']);
  // An answer does not say that the ID exists in another city.
  const answerTo = async (query: string) => {
    const response = await visitor.get(`${PATH}?${query}`);
    const problem = (await response.json()) as Record<string, unknown>;
    // Every request has its own.
    expect(problem.correlationId).toEqual(expect.any(String));
    return { status: response.status(), ...problem, correlationId: null };
  };
  const { districts, departments } = foreign;
  expect(await answerTo(`districtId=${districts.North}`)).toEqual(
    await answerTo(`districtId=${UNKNOWN}`),
  );
  expect(await answerTo(`departmentId=${departments.Roads}`)).toEqual(
    await answerTo(`departmentId=${UNKNOWN}`),
  );
  const upper = await read(visitor, { period: '2026-01', districtId: north.toUpperCase() });
  expect(rowOf(upper.current)).toEqual([2, 1, 0, 0, 0, 1_209_630]);
  const unknown = await root.get(toPath({ cityId: UNKNOWN, districtId: north }), 404);
  expect(await unknown.json()).toMatchObject({ code: 'NOT_FOUND' });
});

const isKnown = async (cityId: string) => {
  const { districts, departments } = await structureOf(cityId);
  return [
    districts.filter((it) => !it.active).length,
    departments.filter((it) => !it.active).length,
  ];
};

test('stage2-statistics-breakdown AC-05 (the answer only) ADM-04 ADM-06 D-3 D-4: hidden, deleted, renamed and unknown', async ({
  root,
}) => {
  test.setTimeout(120_000);
  const admin = await rootVisitor('adminPanel');
  const { districts, departments, unit } = await partsOf(changed);
  const list = `/admin/cities/${changed.id}/departments`;
  const add = async (en: string, uk: string) => {
    const answer = await admin.post(list, { name: { uk, en } }, 201);
    return expectSchema('AdminDepartment', await answer.json());
  };
  const remove = ({ id, version }: AdminDepartment) =>
    admin.call('DELETE', `/admin/departments/${id}?version=${version}`, undefined, 204);
  const snow = await add('Snow', 'Сніг');
  const { units } = await structureOf(changed.id);
  const snowUnit = units.find(
    (it) => it.departmentId === snow.id && it.districtId === districts.North,
  );
  expect(snowUnit).toBeDefined();
  const at = (districtId: string, unitId: string) =>
    created({ cityId: changed.id, districtId, unitId });
  await apply([
    at(districts.North, snowUnit?.id ?? ''),
    at(districts.South, unit(departments.Roads, districts.South)),
    at(districts.North, unit(departments.Roads, districts.North)),
    at(randomUUID(), randomUUID()),
  ]);
  await remove(snow);
  const newSnow = await add('Snow', 'Сніг');
  const empty = await add('Empty', 'Порожня');
  await remove(empty);
  const roads = `/admin/departments/${departments.Roads}`;
  const all = (await structureOf(changed.id)).departments;
  expect(all.find(({ id }) => id === departments.Roads)?.name.en).not.toBe('Streets');
  const name = { uk: 'Вулиці', en: 'Streets' };
  await admin.call('PUT', roads, { version: 1, name }, 200);
  await showDistrict(districts.South, false);
  await expect.poll(() => isKnown(changed.id), { timeout: 20_000 }).toEqual([1, 2]);

  const query = { cityId: changed.id, period: '2026-01' };
  const summary = await read(root, query);
  const rows = (parts: readonly AnalyticsPart[] = []) =>
    new Map(parts.map((row) => [row.id, [row.name?.en, row.isActive, row.current.submitted]]));
  const byDistrict = rows(summary.breakdown?.districts);
  expect(byDistrict).toEqual(
    new Map([
      [districts.North, ['District 1', true, 2]],
      [districts.South, ['District 2', false, 1]],
      ['unknown', [undefined, null, 1]],
    ]),
  );
  const byDepartment = rows(summary.breakdown?.departments);
  expect(byDepartment.get(snow.id)).toEqual(['Snow', false, 1]);
  expect(byDepartment.get(newSnow.id)).toEqual(['Snow', true, 0]);
  expect(byDepartment.get(departments.Roads)).toEqual(['Streets', true, 2]);
  expect(byDepartment.get('unknown')).toEqual([undefined, null, 1]);
  expect(byDepartment.get('none')).toEqual([undefined, null, 0]);
  expect(byDepartment.has(empty.id)).toBe(false);
  // Five of the start and both of the name "Snow", with "unknown" and "none".
  expect(byDepartment.size).toBe(9);
  for (const part of [summary.breakdown?.districts, summary.breakdown?.departments]) {
    expect(totalOf(part ?? [])).toEqual(wholeOf(summary));
  }
  // The names of today, in a period from before.
  const old = await read(root, { ...query, period: '2025' });
  const before = rows(old.breakdown?.departments);
  expect(before.get(departments.Roads)).toEqual(['Streets', true, 0]);
  expect(rows(old.breakdown?.districts).get(districts.South)?.[1]).toBe(false);

  const chosen = await read(root, { ...query, departmentId: empty.id });
  expect(rowOf(chosen.current)).toEqual(NOTHING);
  const listed = rows(chosen.breakdown?.departments);
  expect(listed.get(empty.id)).toEqual(['Empty', false, 0]);
});

test('stage2-statistics-breakdown AC-07 (the read only) D-8: the structure of a city that is no longer published', async () => {
  await changed.close();
  const published = () =>
    inCatalog(async (catalog) => {
      const text = 'SELECT published FROM city WHERE id = $1';
      return (await catalog.query<{ published: boolean }>(text, [changed.id])).rows[0]?.published;
    });
  await expect.poll(published, { timeout: 20_000 }).toBe(false);
  const response = await askStructure(changed.id);
  expect(response.status).toBe(200);
  const { districts, departments, units } = await structureOf(changed.id);
  const byId = (one: { id: string }, other: { id: string }) => one.id.localeCompare(other.id);
  expect(districts.toSorted(byId)).toEqual(
    changed.places
      .map(({ districtId: id }, index) => ({
        ...{ id, name: { uk: `Район ${index + 1}`, en: `District ${index + 1}` } },
        active: index === 0,
      }))
      .toSorted(byId),
  );
  // Five of the start, twice "Snow" and "Empty".
  expect(departments).toHaveLength(8);
  const deleted = departments.filter(({ active }) => !active).map(({ name }) => name);
  expect(deleted.map(({ en }) => en).sort()).toEqual(['Empty', 'Snow']);
  expect(deleted.map(({ uk }) => uk).sort()).toEqual(['Порожня', 'Сніг']);
  expect(units).toHaveLength(16);
  const own = new Set([...districts, ...departments].map(({ id }) => id));
  for (const { districtId, departmentId } of units) {
    expect([own.has(districtId), own.has(departmentId)]).toEqual([true, true]);
  }
  const env = stackEnv();
  for (const token of [
    ...['', env.CATALOG_GATEWAY_TOKEN, env.CATALOG_IDENTITY_TOKEN],
    ...[env.CATALOG_MEDIA_TOKEN, env.CATALOG_COMPLAINT_TOKEN],
  ]) {
    expect((await askStructure(changed.id, token)).status).toBe(401);
  }
  expect((await askStructure(randomUUID())).status).toBe(404);
});
