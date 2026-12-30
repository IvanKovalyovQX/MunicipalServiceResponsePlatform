import { expect, test } from 'vitest';
import { isLate } from './freshness.ts';

test('stage2-city-statistics AC-06 ANL-08 (limit only): figures are late after five minutes', () => {
  const upToDateAt = new Date('2026-03-30T12:00:00Z');
  expect(isLate(upToDateAt, upToDateAt)).toBe(false);
  expect(isLate(upToDateAt, new Date('2026-03-30T12:05:00Z'))).toBe(false);
  expect(isLate(upToDateAt, new Date('2026-03-30T12:05:01Z'))).toBe(true);
  expect(isLate(null, upToDateAt)).toBe(true);
});
