import { describe, expect, it } from 'vitest';
import { framing } from './framing.ts';

describe('AC-04 framing in the part of the map that nothing covers', () => {
  it('keeps the margins of today where nothing covers the map', () => {
    const all = (px: number) => ({ left: px, right: px, top: px, bottom: px });
    expect(framing({ width: 1280, height: 735 }, 0, 48)).toEqual(all(48));
    expect(framing({ width: 1280, height: 735 }, 0, 24)).toEqual(all(24));
    expect(framing({ width: 360, height: 320 }, 0, 48)).toEqual(all(48));
  });

  it('adds the covered column on the left', () => {
    const expected = { left: 456, right: 48, top: 48, bottom: 48 };
    expect(framing({ width: 1280, height: 735 }, 408, 48)).toEqual(expected);
  });

  it.each([
    [768, 959, 408],
    [960, 475, 408],
    [844, 325, 408],
    [768, 60, 408],
    [320, 128, 0],
    [120, 40, 0],
    [360, 320, 408],
  ])('leaves at least half of the free part of %i x %i', (width, height, covered) => {
    const { left, right, top, bottom } = framing({ width, height }, covered, 48);
    const free = width - Math.min(covered, width * 0.75);
    expect(width - left - right).toBeGreaterThanOrEqual(free / 2);
    expect(height - top - bottom).toBeGreaterThanOrEqual(height / 2);
  });

  it('keeps the middle of what is framed in the middle of the free part', () => {
    const { left, right } = framing({ width: 768, height: 959 }, 408, 48);
    expect((left + 768 - right) / 2).toBe((408 + 768) / 2);
  });
});
