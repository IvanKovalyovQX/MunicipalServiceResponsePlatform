import { expect, test } from 'vitest';
import { backoffMs } from './backoff.ts';

test.each([
  [0, 1_000],
  [1, 2_000],
  [2, 4_000],
  [3, 8_000],
  [4, 16_000],
  [5, 30_000],
  [6, 30_000],
  [5_000, 30_000],
])('AC-87 NOT-07: after %i failures in a row the wait is %i ms', (failures, wait) => {
  expect(backoffMs(failures)).toBe(wait);
});
