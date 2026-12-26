import type { CitySettings } from '@msrp/contracts';
import { describe, expect, test } from 'vitest';
import { differing, isAllowed } from './city-settings.ts';

const INITIAL: CitySettings = {
  ...{ resolutionHours: 336, reopenWindowHours: 168, complaintsPerDay: 10 },
  ...{ maxPhotos: 5, maxPhotoBytes: 10_485_760, maxVideos: 1, maxVideoBytes: 104_857_600 },
};

// Numbers of the specification, not of the shared constant, so that a wrong constant is seen.
describe('AC-03, AC-04 ADM-08 D-02: ranges in stored units', () => {
  test.each([
    ['resolutionHours', [24, 720, 8760], [0, 23, 25, 8759, 8784]],
    ['reopenWindowHours', [24, 240, 2160], [0, 12, 36, 2184]],
    ['complaintsPerDay', [1, 2, 100], [0, 101]],
    ['maxPhotos', [1, 20], [0, 21]],
    ['maxPhotoBytes', [1_048_576, 52_428_800], [0, 1, 1_048_575, 1_572_864, 53_477_376]],
    ['maxVideos', [1, 5], [0, 6]],
    ['maxVideoBytes', [1_048_576, 268_435_456], [0, 1_048_577, 269_484_032]],
  ] as const)('%s', (field, allowed, refused) => {
    expect(allowed.map((value) => isAllowed(field, value))).toEqual(allowed.map(() => true));
    expect(refused.map((value) => isAllowed(field, value))).toEqual(refused.map(() => false));
  });
});

test('AC-09, AC-10 D-10: only the settings that differ', () => {
  expect(differing(INITIAL, { ...INITIAL })).toEqual([]);
  expect(differing(INITIAL, { ...INITIAL, maxVideos: 2, resolutionHours: 720 })).toEqual([
    'resolutionHours',
    'maxVideos',
  ]);
});
