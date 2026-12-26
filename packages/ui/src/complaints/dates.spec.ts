import { expect, test } from 'vitest';
import { closingDates, formatDay, formatMoment, formatTime } from './dates.ts';

const KYIV = 'Europe/Kyiv';

test('stage1-complaints AC-73 NFR-01: dates are those of the city, not of the reader', () => {
  const readerZone = process.env.TZ;
  try {
    for (const zone of ['America/New_York', 'Asia/Tokyo']) {
      process.env.TZ = zone;
      expect(new Date('2026-12-25T22:30:00Z').getDate()).toBe(zone === 'Asia/Tokyo' ? 26 : 25);
      // Half past midnight in Kyiv, on the next day.
      expect(formatDay('2026-12-25T22:30:00Z', KYIV, 'en')).toBe('26 December 2026');
      expect(formatDay('2026-12-25T22:30:00Z', KYIV, 'uk')).toBe('26 грудня 2026 р.');
      expect(formatMoment('2026-12-25T22:00:00Z', KYIV, 'en')).toBe('26 December at 00:00');
      expect(formatMoment('2026-12-25T22:00:00Z', KYIV, 'uk')).toBe('26 грудня о 00:00');
      expect(formatTime('2026-12-31T22:05:00Z', KYIV, 'en')).toBe('1 January 2027 at 00:05');
      expect(formatTime('2026-12-31T22:05:00Z', KYIV, 'uk')).toMatch(/^1 січня 2027 р\. о 00:05$/);
      // stage1-moderation AC-49 LIF-09: the end of the reopening, to the minute.
      const end = '2027-05-10T08:15:42Z';
      expect(formatTime(end, KYIV, 'en')).toBe('10 May 2027 at 11:15');
      expect(formatTime(end, KYIV, 'uk')).toBe('10 травня 2027 р. о 11:15');
      // stage1-deadline AC-08 AC-10 SLA-03: deadlines.
      expect(formatTime('2027-01-09T12:20:00Z', KYIV, 'uk')).toBe('9 січня 2027 р. о 14:20');
      expect(formatTime('2027-01-09T12:20:00Z', KYIV, 'en')).toBe('9 January 2027 at 14:20');
      expect(formatTime('2027-02-03T10:00:00Z', KYIV, 'en')).toBe('3 February 2027 at 12:00');
    }
  } finally {
    if (readerZone === undefined) delete process.env.TZ;
    else process.env.TZ = readerZone;
  }
});

test('stage1-moderation AC-51 AC-NFR-04: closings of one day are told apart by the time', () => {
  // Half past midnight in Kyiv belongs to the next day there.
  const times = ['2026-12-25T10:00:00Z', undefined, '2026-12-25T15:05:00Z', '2026-12-25T22:30:00Z'];
  const date = closingDates(times, KYIV, 'en');
  expect(date('2026-12-25T10:00:00Z')).toBe('25 December 2026 at 12:00');
  expect(date('2026-12-25T15:05:00Z')).toBe('25 December 2026 at 17:05');
  expect(date('2026-12-25T22:30:00Z')).toBe('26 December 2026');
});
