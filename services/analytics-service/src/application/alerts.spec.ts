import type { CityStructure } from '@msrp/contracts/internal';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { HttpCatalog } from '../infrastructure/http-catalog.ts';
import { CityStructures, type CatalogDirectory } from './city-structure.ts';
import { Summaries, type CityFacts } from './summary.ts';

/** stage2-overdue-alert: how old a threshold can be, and what is said when none is known. */
const id = (end: string) => `aaaaaaaa-0000-4000-8000-0000000000${end}`;
const [CITY, DISTRICT, DEPARTMENT, UNIT, NEW_UNIT] = ['01', '02', '03', '04', '05'].map(id) as [
  ...[string, string, string, string, string],
];
const name = { uk: 'Назва', en: 'Name' };
const place = { departmentId: DEPARTMENT, districtId: DISTRICT };
const structure = (percent: number, units = [UNIT]): CityStructure => ({
  ...{ districts: [{ id: DISTRICT, name, active: true }] },
  ...{ departments: [{ id: DEPARTMENT, name, active: true }] },
  units: units.map((unit) => ({ id: unit, ...place, overdueThresholdPercent: percent })),
});
const START = Date.parse('2026-03-30T12:00:00Z');
let now = START;
const minutes = (count: number) => (now += count * 60_000);
const clock = { now: () => new Date(now) };
const counts = {
  ...{ submitted: 0, closed: 0, rejected: 0, onTime: 0, reopened: 0, resolutionMs: 0 },
};
let facts: CityFacts;
const factsOf = (unitId: string, overdue: number, active: number): CityFacts => ({
  ...{ lastReadAt: clock.now(), completedAt: clock.now(), firstSubmittedAt: clock.now() },
  pairs: [{ districtId: DISTRICT, unitId, overdue, active, current: counts, previous: counts }],
});
const start = (directory: CatalogDirectory) => {
  const summaries = new Summaries(
    ...([
      { read: () => Promise.resolve(facts) },
      { zoneOf: () => Promise.resolve({ timeZone: 'Europe/Kyiv' }) },
      ...([new CityStructures(directory, clock), { upToDateAt: null, wasRefused: false }] as const),
      clock,
    ] as const),
  );
  return () => summaries.read({ cityId: CITY, isChosen: false });
};
const thresholdsIn = ({ breakdown }: Awaited<ReturnType<ReturnType<typeof start>>>) =>
  breakdown?.alerts.map(({ thresholdPercent }) => thresholdPercent);

beforeEach(() => {
  now = START;
  facts = factsOf(UNIT, 1, 4);
  vi.spyOn(console, 'error').mockReturnValue(undefined);
});
afterEach(() => vi.unstubAllGlobals());

test('stage2-overdue-alert AC-06 (a) (b) ANL-05 NFR-06: a changed threshold after 5 minutes, the last one while the catalog is silent', async () => {
  const structureOf = vi.fn(() => Promise.resolve(structure(20)));
  const read = start({ structureOf });
  expect(thresholdsIn(await read())).toEqual([20]);
  structureOf.mockResolvedValue(structure(25));
  minutes(4);
  expect(thresholdsIn(await read())).toEqual([20]);
  minutes(1);
  expect(thresholdsIn(await read())).toEqual([]);

  structureOf.mockClear().mockRejectedValue(new Error('down'));
  minutes(60);
  // 1 of 4 is above 20 and not above 25.
  expect(thresholdsIn(await read())).toEqual([]);
  expect(structureOf).toHaveBeenCalledOnce();
  facts = factsOf(UNIT, 2, 4);
  expect(thresholdsIn(await read())).toEqual([25]);
});

test('stage2-overdue-alert AC-06 (c) (d) (e) NFR-06: without thresholds no unit is judged', async () => {
  const unknown = { overdueNow: { active: 4, overdue: 1 }, breakdown: null, history: 'COMPLETE' };
  const silent = start({ structureOf: () => Promise.reject(new Error('down')) });
  expect(await silent()).toMatchObject(unknown);

  const real = new HttpCatalog('http://catalog.test', 'token');
  const answer = (units: object[]) =>
    vi.stubGlobal('fetch', () => Promise.resolve(Response.json({ ...structure(20), units })));
  for (const threshold of [undefined, 0, 100, 19.5]) {
    answer([{ id: UNIT, ...place, overdueThresholdPercent: threshold }]);
    expect(await start(real)(), String(threshold)).toMatchObject(unknown);
  }
  answer([{ id: UNIT, ...place, overdueThresholdPercent: 20 }]);
  const read = start(real);
  expect(thresholdsIn(await read())).toEqual([20]);

  facts = { ...facts, lastReadAt: null, completedAt: null };
  expect(await read()).toMatchObject({ history: 'PREPARING', breakdown: null, overdueNow: null });
});

test('stage2-overdue-alert AC-02 (the unknown unit): a new unit is judged once its structure was read', async () => {
  facts = factsOf(NEW_UNIT, 1, 1);
  const structureOf = vi.fn(() => Promise.resolve(structure(20)));
  const read = start({ structureOf });
  structureOf
    .mockResolvedValueOnce(structure(20))
    .mockResolvedValue(structure(20, [UNIT, NEW_UNIT]));
  expect(thresholdsIn(await read())).toEqual([]);
  // The first answer has asked again, without waiting.
  await vi.waitFor(() => expect(structureOf).toHaveBeenCalledTimes(2));
  await Promise.resolve();
  expect(thresholdsIn(await read())).toEqual([20]);
  expect(structureOf).toHaveBeenCalledTimes(2);
});
