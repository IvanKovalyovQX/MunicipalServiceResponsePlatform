import { beforeEach, expect, test, vi } from 'vitest';
import type { ZoneAnswer } from './city-zones.ts';
import { Summaries, type CityFacts } from './summary.ts';

const CITY = 'aaaaaaaa-0000-4000-8000-000000000001';
const NOW = new Date('2026-03-30T12:00:00Z');
const figures = {
  ...{ submitted: 1, closed: 2, rejected: 3, onTime: 4, reopened: 5, resolutionSeconds: 6 },
};
const facts: CityFacts = {
  ...{ lastReadAt: NOW, completedAt: NOW, firstSubmittedAt: new Date('2024-02-28T22:00:00Z') },
  ...{ current: figures, previous: { ...figures, submitted: 9 } },
  overdueNow: { active: 10, overdue: 3 },
};
const read = vi.fn<(...values: unknown[]) => Promise<CityFacts>>(() => Promise.resolve(facts));
let zone: ZoneAnswer;
let completeness = { upToDateAt: NOW as Date | null, wasRefused: false };
const summary = (request: { isChosen?: boolean; period?: string } = {}) =>
  new Summaries({ read }, { zoneOf: () => Promise.resolve(zone) }, completeness, {
    now: () => NOW,
  }).read({ cityId: CITY, isChosen: false, ...request });

beforeEach(() => {
  read.mockReset().mockResolvedValue(facts);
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
    overdueNow: { active: 10, overdue: 3 },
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
