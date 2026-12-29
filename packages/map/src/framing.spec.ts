import { describe, expect, it } from 'vitest';
import { framing, slideClear, slideUp } from './framing.ts';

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

describe('AC-05 a clicked object is moved clear of the window', () => {
  it.each([
    ['wholly under it', 100, 324],
    ['partly under it', 400, 24],
    ['beyond the edge of the map', -50, 474],
    ['at its edge', 408, 0],
    ['beside it', 420, 0],
    ['far from it', 900, 0],
  ])('%s', (_name, left, slide) => {
    expect(slideClear(left, 408)).toBe(slide);
  });

  it('never moves where nothing covers the map', () => {
    expect(slideClear(100, 0)).toBe(0);
    expect(slideClear(-100, 0)).toBe(0);
  });
});

describe('stage1-look-object AC-02 a tapped object is moved up into the strip above the window', () => {
  it.each([
    ['wholly in the strip', 100, 180, 0],
    ['with its outline just in the strip', 100, 222, 0],
    ['with its outline under the window', 100, 223, 15],
    ['partly under the window', 200, 260, 52],
    ['wholly under the window', 250, 310, 102],
    ['nearly as high as the strip: in its middle', 100, 316, 96],
    ['higher than the strip: from its top', 50, 310, 50],
    ['higher than the strip and above the screen already', -20, 310, 0],
  ])('%s', (_name, top, bottom, slide) => {
    expect(slideUp(top, bottom, 224)).toBe(slide);
  });

  it('never moves where there is no window over the map', () => {
    expect(slideUp(250, 310, Infinity)).toBe(0);
  });
});
