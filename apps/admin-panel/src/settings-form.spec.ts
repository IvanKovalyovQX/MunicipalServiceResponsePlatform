import type { CitySettings } from '@msrp/contracts';
import { expect, test } from 'vitest';
import { fromText, readTexts, toTexts } from './settings-form.ts';

const initial: CitySettings = {
  ...{ resolutionHours: 336, reopenWindowHours: 168, complaintsPerDay: 10 },
  ...{ maxPhotos: 5, maxPhotoBytes: 10_485_760, maxVideos: 1, maxVideoBytes: 104_857_600 },
};
const texts = {
  ...{ resolutionHours: '14', reopenWindowHours: '7', complaintsPerDay: '10' },
  ...{ maxPhotos: '5', maxPhotoBytes: '10', maxVideos: '1', maxVideoBytes: '100' },
};

test('stage1-admin-settings AC-02 AC-03 ADM-08: days, counts and MB on the page, stored units to the server', () => {
  expect(toTexts(initial)).toEqual(texts);
  expect(readTexts(texts, initial)).toEqual({ wanted: initial, reasons: {} });
  const most = {
    ...{ resolutionHours: '365', reopenWindowHours: '90', complaintsPerDay: '100' },
    ...{ maxPhotos: '20', maxPhotoBytes: '50', maxVideos: '5', maxVideoBytes: '256' },
  };
  expect(readTexts(most, initial)).toEqual({
    wanted: {
      ...{ resolutionHours: 8760, reopenWindowHours: 2160, complaintsPerDay: 100 },
      ...{ maxPhotos: 20, maxPhotoBytes: 52_428_800, maxVideos: 5, maxVideoBytes: 268_435_456 },
    },
    reasons: {},
  });
});

test('stage1-admin-settings AC-02 D-12: a stored value that does not fit stays until it is changed', () => {
  const stored: CitySettings = {
    ...{ ...initial, resolutionHours: 36, maxPhotoBytes: 1_500_000 },
    ...{ complaintsPerDay: 500, maxPhotos: 0, maxVideoBytes: 1_073_741_824 },
  };
  const shown = toTexts(stored);
  expect(shown).toEqual({
    ...{ resolutionHours: '', reopenWindowHours: '7', complaintsPerDay: '500' },
    ...{ maxPhotos: '0', maxPhotoBytes: '', maxVideos: '1', maxVideoBytes: '1024' },
  });
  expect(readTexts({ ...shown, reopenWindowHours: '10' }, stored)).toEqual({
    ...{ wanted: { ...stored, reopenWindowHours: 240 }, reasons: {} },
  });
  // Another value has to be allowed.
  expect(fromText('complaintsPerDay', '499', 500)).toBe('INVALID');
  expect(fromText('maxPhotos', '', 0)).toBe('REQUIRED');
  expect(fromText('resolutionHours', '2', 36)).toBe(48);
});

test.each([
  ['1', 24],
  ['365', 8760],
  ['0', 'INVALID'],
  ['366', 'INVALID'],
  [' 30 ', 720],
  ['007', 168],
  ['7,5', 'INVALID'],
  ['7.5', 'INVALID'],
  ['-1', 'INVALID'],
  ['+1', 'INVALID'],
  ['1e2', 'INVALID'],
  ['1 0', 'INVALID'],
  ['abc', 'INVALID'],
  ['٣', 'INVALID'],
  ['9'.repeat(400), 'INVALID'],
  ['', 'REQUIRED'],
  ['   ', 'REQUIRED'],
])('stage1-admin-settings AC-04 D-16: "%s" as deadline in days', (text, result) => {
  expect(fromText('resolutionHours', text, 336)).toBe(result);
});

test('stage1-admin-settings AC-04: every wrong field is named', () => {
  const typed = { ...texts, resolutionHours: '366', complaintsPerDay: '', maxPhotos: '20' };
  expect(readTexts(typed, initial).reasons).toEqual({
    ...{ 'wanted.resolutionHours': 'INVALID', 'wanted.complaintsPerDay': 'REQUIRED' },
  });
});
