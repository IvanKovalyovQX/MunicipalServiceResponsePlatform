import { expect, test } from 'vitest';
import { lastNumber } from './number-jump.ts';

test.each([
  ['the named set only', 100_007, [], 110_007],
  ['a newer set with a higher number', 100_007, [100_500, 100_007], 110_500],
  ['a newer set with a lower number', 100_500, [100_007, 100_500], 110_500],
  ['a set between a newer and an older one', 100_007, [100_001, 100_500, 100_007], 110_500],
])('AC-08 DF-07 P-4: 10,000 numbers are skipped from %s', (_, restored, saved, last) => {
  expect(lastNumber(restored, saved)).toBe(last);
});
