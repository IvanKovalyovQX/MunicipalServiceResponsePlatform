import { expect, test } from 'vitest';
import { formatDay, formatMoment, formatTime } from './dates.ts';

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
    }
  } finally {
    if (readerZone === undefined) delete process.env.TZ;
    else process.env.TZ = readerZone;
  }
});
