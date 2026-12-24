import { expect, test } from 'vitest';
import { INITIAL_CATEGORIES, INITIAL_REASONS, INITIAL_SETTINGS } from './initial-data.ts';

test('AC-01 ADM-06: codes are distinct and every text has both languages', () => {
  const codes = INITIAL_CATEGORIES.map(({ code }) => code);
  expect(codes).toEqual(['public-amenities', 'plumbing', 'electrical', 'road', 'repair']);
  const texts = [
    ...INITIAL_CATEGORIES.flatMap((row) => [row.category, row.examples, row.department]),
    ...INITIAL_REASONS.map(({ name }) => name),
  ];
  for (const { uk, en } of texts) {
    expect(uk).toMatch(/^[А-ЯІЇЄҐ][а-яіїєґА-ЯІЇЄҐ’, ]+$/);
    expect(en).toMatch(/^[A-Z][A-Za-z, ]+$/);
  }
});

test('AC-02 ADM-08: the initial limits', () => {
  expect(INITIAL_SETTINGS).toEqual({
    resolution_hours: 336,
    reopen_window_hours: 168,
    complaints_per_day: 10,
    max_photos: 5,
    max_photo_bytes: 10_485_760,
    max_videos: 1,
    max_video_bytes: 104_857_600,
  });
});
