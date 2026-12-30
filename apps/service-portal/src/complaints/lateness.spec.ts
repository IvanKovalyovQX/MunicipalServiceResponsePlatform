import { afterEach, expect, test } from 'vitest';
import { daysLate } from './lateness.ts';

const DUE = '2026-12-20T09:00:00Z';
const [MINUTE, HOUR, DAY] = [60_000, 3_600_000, 86_400_000];
const after = (ms: number, status: 'OPEN' | 'IN_PROGRESS' | 'CLOSED' | 'REJECTED' = 'OPEN') =>
  daysLate({ status, dueAt: DUE }, Date.parse(DUE) + ms);
const zone = process.env.TZ;
afterEach(() => {
  process.env.TZ = zone;
});

test.each([
  ...[[-MINUTE, null] as const, [-1, null] as const, [0, 0] as const, [MINUTE, 0] as const],
  ...[[23 * HOUR + 59 * MINUTE, 0] as const, [DAY - 1, 0] as const, [DAY, 1] as const],
  ...[[2 * DAY - 1, 1] as const, [2 * DAY, 2] as const, [5 * DAY, 5] as const],
  ...[[11 * DAY, 11] as const, [21 * DAY, 21] as const, [22 * DAY, 22] as const],
])('stage1-look-lists AC-06 D-08: %d ms after the deadline is %s full days', (ms, days) => {
  expect(after(ms)).toBe(days);
  expect(after(ms, 'IN_PROGRESS')).toBe(days);
});

test('stage1-look-lists AC-07: what is resolved or rejected is never late', () => {
  expect(after(3 * DAY)).toBe(3);
  expect(after(3 * DAY, 'CLOSED')).toBeNull();
  expect(after(3 * DAY, 'REJECTED')).toBeNull();
});

test.each(['Europe/Kyiv', 'America/New_York'])(
  'stage1-look-lists AC-06 D-08: elapsed time, not calendar days, on a computer in %s',
  (tz) => {
    process.env.TZ = tz;
    const days = (dueAt: string, now: string) =>
      daysLate({ status: 'OPEN', dueAt }, Date.parse(now));
    // From noon to noon in Kyiv: 23 hours when summer time starts, 25 when it ends.
    expect(days('2027-03-27T10:00:00Z', '2027-03-28T09:00:00Z')).toBe(0);
    expect(days('2027-10-30T09:00:00Z', '2027-10-31T10:00:00Z')).toBe(1);
  },
);
