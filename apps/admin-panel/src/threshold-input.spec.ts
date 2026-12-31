import { expect, test } from 'vitest';
import { readPercent } from './threshold-input.ts';

test('stage2-overdue-threshold AC-09 (reading only) ADM-08: only a whole number from 1 to 99 is taken', () => {
  for (const [text, percent] of [
    ...([['1', 1] as const, ['20', 20] as const, ['99', 99] as const] as const),
    ...([[' 35 ', 35] as const, ['05', 5] as const] as const),
  ]) {
    expect(readPercent(text), text).toBe(percent);
  }
  for (const text of ['', '   ']) expect(readPercent(text)).toBe('REQUIRED');
  for (const text of [
    ...['0', '100', '000', '19.9', '19,9', '2e1', '0x14', '20%', '+20', '-1', 'abc', '2 0'],
    ...['２０', '9'.repeat(400)],
  ]) {
    expect(readPercent(text), text).toBe('INVALID');
  }
});
