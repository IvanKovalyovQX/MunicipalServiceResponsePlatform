import { expect, test } from 'vitest';
import { localDay } from './local-day.ts';

const day = (now: string, zone = 'Europe/Kyiv') => {
  const { start, end } = localDay(new Date(now), zone);
  const hours = (end.getTime() - start.getTime()) / 3_600_000;
  return { start: start.toISOString(), end: end.toISOString(), hours };
};

test.each([
  ['2026-12-25T12:00:00Z', '2026-12-24T22:00:00.000Z', '2026-12-25T22:00:00.000Z', 24],
  // The clocks go forward on 28 March 2027 and back on 31 October 2027.
  ['2027-03-27T21:59:50Z', '2027-03-26T22:00:00.000Z', '2027-03-27T22:00:00.000Z', 24],
  ['2027-03-28T20:59:50Z', '2027-03-27T22:00:00.000Z', '2027-03-28T21:00:00.000Z', 23],
  ['2027-10-31T21:59:50Z', '2027-10-30T21:00:00.000Z', '2027-10-31T22:00:00.000Z', 25],
])('AC-28 CMP-10: the Kyiv day of %s', (now, start, end, hours) => {
  expect(day(now)).toEqual({ start, end, hours });
});

test('AC-28: midnight belongs to the new day and the moment before it to the old one', () => {
  const midnight = '2027-03-27T22:00:00.000Z';
  expect(day(midnight).start).toBe(midnight);
  expect(day('2027-03-27T21:59:59.999Z').end).toBe(midnight);
});

test('CMP-10: each city has its own day', () => {
  expect(day('2026-12-25T23:00:00Z', 'America/New_York').start).toBe('2026-12-25T05:00:00.000Z');
  // Its clocks skip midnight on 5 September 2027, so that day starts at one o'clock.
  expect(day('2027-09-05T12:00:00Z', 'America/Santiago').hours).toBe(23);
});
