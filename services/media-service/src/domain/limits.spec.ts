import { describe, expect, test } from 'vitest';
import { CEILING_BYTES, effectiveLimit, isTooLarge, isTooLong, videoResultSize } from './limits.ts';

test.each([
  [10_485_760, 10_485_760],
  [0, 0],
  [CEILING_BYTES, 268_435_456],
  [1_000_000_000, 268_435_456],
])('AC-08 OI-03: a city limit of %i bytes counts as %i', (limit, expected) => {
  expect(effectiveLimit(limit)).toBe(expected);
});

test.each([
  [3840, 2160, false],
  [4096, 2160, false],
  [2160, 4096, false],
  [4098, 2160, true],
  [3840, 2162, true],
  [2162, 3840, true],
  [2160, 4098, true],
])('AC-27 CMP-03: a video of %i×%i, too large: %s', (width, height, expected) => {
  expect(isTooLarge('VIDEO', { width, height })).toBe(expected);
});

test.each([
  [10_000, 10_000, false],
  [10_001, 10_000, true],
  [60_000, 60_000, true],
])('AC-26 CMP-03: a photo of %i×%i, too large: %s', (width, height, expected) => {
  expect(isTooLarge('PHOTO', { width, height })).toBe(expected);
});

test.each([
  [300, false],
  [300.5, false],
  [300.99, false],
  [301, true],
])('AC-28 OI-02: %f s is too long: %s', (seconds, expected) => {
  expect(isTooLong(seconds)).toBe(expected);
});

describe('AC-22 DF-17: sizes of video results', () => {
  test.each([
    [3840, 2160, 1920, 1080],
    [2160, 3840, 1080, 1920],
    [4096, 2160, 1920, 1012],
    [641, 361, 640, 360],
    [640, 360, 640, 360],
    [1920, 1080, 1920, 1080],
    [1, 1, 2, 2],
  ])('%i×%i becomes %i×%i', (width, height, toWidth, toHeight) => {
    expect(videoResultSize({ width, height })).toEqual({ width: toWidth, height: toHeight });
  });
});
