import { describe, expect, test } from 'vitest';
import { partOf, stagesOf, verdictOf } from './plan.ts';

describe('stage1-speed: one part', () => {
  test.each([
    ['reads', ['checks', 'preparation', 'restart', 'waiting', 'data', 'reads']],
    ['mix', ['checks', 'preparation', 'restart', 'data', 'mix']],
    ['map', ['checks', 'preparation', 'restart', 'map']],
  ] as const)('AC-07 --only %s runs stages %s and never says PASSED', (part, stages) => {
    expect(partOf(['--', '--only', part])).toBe(part);
    expect(stagesOf(part)).toEqual(stages);
    expect(verdictOf(part, [])).toEqual({
      ...{ lines: [`SPEED: PARTIAL (${part}), not a release result`], code: 2 },
    });
    expect(verdictOf(part, ['x'])).toEqual({ lines: ['- x', 'SPEED: FAILED'], code: 1 });
  });

  test('AC-07 a wrong argument is refused, and without one everything runs', () => {
    expect(() => partOf(['--only', 'maps'])).toThrow('--only has to be one of reads, mix, map');
    expect(() => partOf(['--samples', '5'])).toThrow();
    expect(stagesOf(partOf([]))).toHaveLength(8);
  });
});
