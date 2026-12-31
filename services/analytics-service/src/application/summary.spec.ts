import { beforeEach, expect, test, vi } from 'vitest';
import type { CityStructure } from '@msrp/contracts/internal';
import type { ZoneAnswer } from './city-zones.ts';
import { Summaries, type CityFacts, type SummaryRequest } from './summary.ts';

const CITY = 'aaaaaaaa-0000-4000-8000-000000000001';
const NOW = new Date('2026-03-30T12:00:00Z');
const figures = {
  ...{ submitted: 1, closed: 2, rejected: 3, onTime: 4, reopened: 5, resolutionSeconds: 6 },
};
const PLACE = 'aaaaaaaa-0000-4000-8000-00000000000d';
const DEPARTMENT = 'aaaaaaaa-0000-4000-8000-00000000000e';
const UNIT = 'aaaaaaaa-0000-4000-8000-00000000000f';
const name = { uk: 'Назва', en: 'Name' };
const structure: CityStructure = {
  ...{ districts: [{ id: PLACE, name, active: true }] },
  ...{ departments: [{ id: DEPARTMENT, name, active: true }] },
  units: [{ id: UNIT, departmentId: DEPARTMENT, districtId: PLACE, overdueThresholdPercent: 20 }],
};
const { resolutionSeconds, ...counts } = figures;
const measured = { ...counts, resolutionMs: resolutionSeconds * 1_000 };
const facts: CityFacts = {
  ...{ lastReadAt: NOW, completedAt: NOW, firstSubmittedAt: new Date('2024-02-28T22:00:00Z') },
  pairs: [
    {
      ...{ districtId: PLACE, unitId: UNIT, active: 10, overdue: 3 },
      ...{ current: measured, previous: { ...measured, submitted: 9 } },
    },
  ],
};
const structureOf = vi.fn<(cityId: string) => Promise<CityStructure | null>>();
const readAgain = vi.fn<(cityId: string) => Promise<CityStructure | null>>();
const read = vi.fn<(...values: unknown[]) => Promise<CityFacts>>(() => Promise.resolve(facts));
let zone: ZoneAnswer;
let completeness = { upToDateAt: NOW as Date | null, wasRefused: false };
const zoneOf = vi.fn(() => Promise.resolve(zone));
const summary = (request: Partial<SummaryRequest> = {}) =>
  new Summaries({ read }, { zoneOf }, { structureOf, readAgain }, completeness, {
    now: () => NOW,
  }).read({ cityId: CITY, isChosen: false, ...request });

beforeEach(() => {
  read.mockReset().mockResolvedValue(facts);
  structureOf.mockReset().mockResolvedValue(null);
  readAgain.mockReset().mockResolvedValue(null);
  zone = { timeZone: 'Europe/Kyiv' };
  completeness = { upToDateAt: NOW, wasRefused: false };
  vi.spyOn(console, 'error').mockReturnValue(undefined);
});

test('stage2-city-statistics AC-02 AC-03 (answer only): the fields of the contract', async () => {
  expect(await summary()).toEqual({
    ...{ cityId: CITY, timezone: 'Europe/Kyiv', today: '2026-03-30', firstDay: '2024-02-29' },
    period: { id: '2026-03', from: '2026-03-01', to: '2026-03-30', isUnfinished: true },
    previousPeriod: { id: '2026-02', from: '2026-02-01', to: '2026-02-28' },
    ...{ current: figures, previous: { ...figures, submitted: 9 } },
    ...{ overdueNow: { active: 10, overdue: 3 }, breakdown: null },
    ...{ upToDateAt: '2026-03-30T12:00:00.000Z', isLate: false, history: 'COMPLETE' },
  });
  const [cityId, current, previous] = read.mock.calls[0] ?? [];
  expect(cityId).toBe(CITY);
  expect(current).toMatchObject({ start: new Date('2026-02-28T22:00:00Z'), end: NOW });
  expect(previous).toMatchObject({ end: new Date('2026-02-28T22:00:00Z') });
});

test('stage2-city-statistics AC-07 (a) (answer only): while preparing there are no figures', async () => {
  read.mockResolvedValue({ ...facts, lastReadAt: null, completedAt: null });
  expect(await summary()).toMatchObject({
    ...{ firstDay: null, current: null, previous: null, overdueNow: null, history: 'PREPARING' },
    breakdown: null,
    today: '2026-03-30',
  });
  read.mockResolvedValue({ ...facts, firstSubmittedAt: null });
  completeness = { upToDateAt: null, wasRefused: true };
  expect(await summary()).toMatchObject({
    ...{ firstDay: null, current: figures, history: 'INCOMPLETE', upToDateAt: null, isLate: true },
  });
});

test('stage2-city-statistics AC-04 (503 only): a failing store gives no figures', async () => {
  read.mockRejectedValue(new Error('down'));
  await expect(summary()).rejects.toMatchObject({ status: 503, code: 'SERVICE_UNAVAILABLE' });
});

test('stage2-city-statistics AC-05 (b): without a time zone there are no figures', async () => {
  const unavailable = { status: 503, code: 'SERVICE_UNAVAILABLE' };
  const period = '2026-01';
  for (const reason of ['NO_ANSWER', 'NOT_LISTED'] as const) {
    zone = { timeZone: null, reason };
    await expect(summary({ period }), reason).rejects.toMatchObject(unavailable);
  }
  // Only a city that a person has chosen can be unknown.
  await expect(summary({ isChosen: true })).rejects.toMatchObject({ status: 404 });
  zone = { timeZone: null, reason: 'NO_ANSWER' };
  await expect(summary({ isChosen: true })).rejects.toMatchObject(unavailable);
  expect(read).not.toHaveBeenCalled();
});

test('stage2-city-statistics AC-04 D-2: a future period is refused by the day of the city', async () => {
  const refused = { status: 400, code: 'VALIDATION_FAILED' };
  await expect(summary({ period: '2026-04' })).rejects.toMatchObject(refused);
  await expect(summary({ period: '2027' })).rejects.toMatchObject(refused);
  expect(read).not.toHaveBeenCalled();
});

test('stage2-statistics-breakdown AC-06 (b) (c) D-5: without names the city stays, and nothing stands in for a part', async () => {
  const city = await summary();
  expect(city).toMatchObject({ current: figures, history: 'COMPLETE', breakdown: null });
  read.mockClear();
  const unavailable = { status: 503, code: 'SERVICE_UNAVAILABLE' };
  for (const choice of [
    { districtId: PLACE },
    { departmentId: DEPARTMENT },
    { departmentId: 'none' },
  ]) {
    await expect(summary(choice)).rejects.toMatchObject(unavailable);
  }
  expect(read).not.toHaveBeenCalled();

  // Both are asked before either has answered.
  let answerZone: (answer: ZoneAnswer) => void = () => undefined;
  zoneOf.mockReturnValueOnce(new Promise((resolve) => (answerZone = resolve)));
  structureOf.mockClear().mockResolvedValue(structure);
  const waiting = summary();
  expect(zoneOf).toHaveBeenCalled();
  expect(structureOf).toHaveBeenCalledExactlyOnceWith(CITY);
  answerZone(zone);
  expect((await waiting).breakdown?.departments.map(({ id }) => id)).toEqual([DEPARTMENT, 'none']);
});

test('stage2-statistics-breakdown AC-04 (order only), spec 5.4: a part that is not known is read again, then refused', async () => {
  const fieldsOf = async (request: Partial<SummaryRequest>) => {
    const error: unknown = await summary(request).catch((reason: unknown) => reason);
    expect(error).toMatchObject({ status: 400, code: 'VALIDATION_FAILED' });
    return (error as { errors: { field: string }[] }).errors.map(({ field }) => field);
  };
  structureOf.mockResolvedValue({ ...structure, departments: [], units: [] });
  readAgain.mockResolvedValue(structure);
  expect(await summary({ departmentId: DEPARTMENT })).toMatchObject({ current: figures });
  expect(readAgain).toHaveBeenCalledExactlyOnceWith(CITY);

  structureOf.mockResolvedValue(structure);
  const other = 'cccccccc-0000-4000-8000-000000000001';
  expect(await fieldsOf({ districtId: other })).toEqual(['districtId']);
  expect(await fieldsOf({ districtId: PLACE, departmentId: other })).toEqual(['departmentId']);
  expect(await fieldsOf({ districtId: other, departmentId: other })).toEqual([
    ...['districtId', 'departmentId'],
  ]);
  // The period comes first, an unknown city before both.
  expect(await fieldsOf({ districtId: other, period: '2026-04' })).toEqual(['period']);
  zone = { timeZone: null, reason: 'NOT_LISTED' };
  await expect(summary({ isChosen: true, districtId: other })).rejects.toMatchObject({
    status: 404,
  });
  zone = { timeZone: 'Europe/Kyiv' };
  // Also while there are no figures.
  read.mockResolvedValue({ ...facts, lastReadAt: null, completedAt: null });
  expect(await fieldsOf({ districtId: other })).toEqual(['districtId']);
  expect(await summary({ districtId: PLACE })).toMatchObject({ current: null, breakdown: null });
});

test('stage2-statistics-breakdown AC-06 (d) (answer only): an unknown unit does not hold up the answer', async () => {
  structureOf.mockResolvedValue({ ...structure, units: [] });
  readAgain.mockReturnValue(new Promise(() => undefined));
  const { breakdown } = await summary();
  expect(breakdown?.departments.map(({ id }) => id)).toEqual([DEPARTMENT, 'unknown', 'none']);
  expect(readAgain).toHaveBeenCalledExactlyOnceWith(CITY);
  structureOf.mockResolvedValue(structure);
  readAgain.mockClear();
  await summary();
  expect(readAgain).not.toHaveBeenCalled();
});
