import { expect, test } from 'vitest';
import { thresholdChange } from './threshold.ts';

test.each([
  [20, 20, 35, 'SET'],
  [35, 35, 1, 'SET'],
  [1, 1, 99, 'SET'],
  [20, 20, 20, 'SAME'],
  [30, 20, 40, 'STALE'],
  [30, 20, 30, 'STALE'],
])(
  'stage2-overdue-threshold AC-05 (the rule only) ADM-08: from %i, seen %i, wanted %i: %s',
  (now, seenPercent, percent, step) => {
    expect(thresholdChange(now, { seenPercent, percent })).toBe(step);
  },
);
