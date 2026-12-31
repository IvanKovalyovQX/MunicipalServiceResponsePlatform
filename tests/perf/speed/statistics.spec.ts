import type { AnalyticsSummary } from '@msrp/contracts';
import { PERIOD_FORMAT } from '@msrp/contracts/statistics';
import { expect, test } from 'vitest';
import { READS } from './reads.ts';
import { endedPeriods, forms, holds, SUMMARY } from './statistics.ts';

const figures = {
  ...{ submitted: 50_000, closed: 20_000, rejected: 5_000, onTime: 20_000, reopened: 0 },
  resolutionSeconds: 1,
};
const overdueNow = { active: 50_000, overdue: 500 };
const part = { id: 'a', name: null, isActive: true, current: figures, overdueNow };
const alert = { districtId: 'a', departmentId: 'b', active: 10, overdue: 5, thresholdPercent: 1 };
const breakdown = { districts: [part], departments: [part], alerts: [alert] };
const good: AnalyticsSummary = {
  ...{ cityId: 'c', timezone: 'Europe/Kyiv', today: '2026-12-31', firstDay: '2024-07-14' },
  period: { id: '2025', from: '2025-01-01', to: '2025-12-31', isUnfinished: false },
  previousPeriod: { id: '2024', from: '2024-01-01', to: '2024-12-31' },
  ...{ current: figures, previous: figures, overdueNow, breakdown },
  ...{ upToDateAt: '2026-12-31T10:00:00.000Z', isLate: false, history: 'COMPLETE' },
};
const check = (change: Partial<AnalyticsSummary>, period?: string) =>
  holds(period)({ ...good, ...change });

test('stage2-speed AC-03 NFR-04 ANL-01 six forms are measured, each by who may ask it', async () => {
  const ids = { cityId: 'c', districtId: 'd', departmentId: 'e' };
  const now = new Date('2026-12-31T21:59:00Z');
  expect(forms(ids, now).map(({ name, who, path }) => [name, who, path])).toEqual([
    ['present month', 'portalAdmin', SUMMARY],
    ['quarter', 'controller', `${SUMMARY}?period=2026-Q3`],
    ['year', 'portalAdmin', `${SUMMARY}?period=2025`],
    ['year, district', 'controller', `${SUMMARY}?period=2025&districtId=d`],
    [
      'year, district and department',
      'portalAdmin',
      `${SUMMARY}?period=2025&districtId=d&departmentId=e`,
    ],
    ['year, platform admin', 'platformAdmin', `${SUMMARY}?period=2025&cityId=c`],
  ]);
  const read = READS.find(({ path }) => path === SUMMARY);
  expect(await read?.variants(ids as Parameters<typeof read.variants>[0])).toHaveLength(6);
});

test('stage2-speed AC-03 the periods have ended by the day of Kyiv', () => {
  // Midnight of Kyiv is two hours before that of UTC.
  expect(endedPeriods(new Date('2026-12-31T22:00:00Z'))).toEqual({
    ...{ quarter: '2026-Q4', year: '2026' },
  });
  expect(endedPeriods(new Date('2026-04-01T12:00:00Z'))).toEqual({
    ...{ quarter: '2026-Q1', year: '2025' },
  });
  for (const id of Object.values(endedPeriods(new Date()))) expect(id).toMatch(PERIOD_FORMAT);
});

test('stage2-speed AC-03 a full answer is good, also for a month that has just begun', () => {
  expect(check({}, '2025')).toBe(true);
  const month = { id: '2027-01', from: '2027-01-01', to: '2027-01-01', isUnfinished: true };
  const current = { ...figures, submitted: 4, closed: 0 };
  expect(check({ today: '2027-01-01', period: month, current })).toBe(true);
});

test.each<[string, Partial<AnalyticsSummary>, string?]>([
  ['another period', {}, '2024'],
  ['an ended period instead of the present month', {}, undefined],
  ['a period that has not ended', { period: { ...good.period, isUnfinished: true } }, '2025'],
  ['no figures', { current: null }, '2025'],
  ['nothing submitted', { current: { ...figures, submitted: 0 } }, '2025'],
  ['nothing resolved', { current: { ...figures, closed: 0 } }, '2025'],
  ['no overdue complaints', { overdueNow: null }, '2025'],
  ['nothing active', { overdueNow: { active: 0, overdue: 0 } }, '2025'],
  ['no districts and departments', { breakdown: null }, '2025'],
  ['no districts', { breakdown: { ...breakdown, districts: [] } }, '2025'],
  ['no departments', { breakdown: { ...breakdown, departments: [] } }, '2025'],
  ['no unit above its threshold', { breakdown: { ...breakdown, alerts: [] } }, '2025'],
  ['an incomplete history', { history: 'INCOMPLETE' }, '2025'],
  ['a history that is still read', { history: 'PREPARING' }, '2025'],
])('stage2-speed AC-03 an answer with %s is an error', (_, change, period) => {
  expect(check(change, period)).toBe(false);
});
