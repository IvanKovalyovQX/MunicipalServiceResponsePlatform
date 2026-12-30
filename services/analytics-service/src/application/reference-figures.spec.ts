import { expect, test } from 'vitest';
import { CITY_FIGURES } from '../../test/fixtures/reference-dataset.ts';

/** Typed by hand from AC-01, so that neither the document nor its reader is trusted alone. */
test('stage2-city-statistics AC-01 (expected values only): the document says what AC-01 does', () => {
  expect(Object.fromEntries(CITY_FIGURES)).toEqual({
    'January 2026': [3, 3, 1, 1, 0, 6_652_829],
    'December 2025': [3, 3, 1, 3, 2, 1_425_599],
    'Q4 2025': [6, 5, 2, 5, 2, 2_505_599],
    'Q3 2025': [1, 1, 0, 0, 1, 4_881_599],
    'Year 2025': [10, 9, 3, 7, 3, 10_317_597],
    'Year 2024': [2, 1, 0, 1, 0, 345_600],
    'March 2026': [8, 1, 0, 0, 1, 4_320_000],
    'February 2026': [3, 1, 1, 1, 0, 216_001],
    'Q1 2026 and year 2026': [14, 5, 2, 2, 1, 11_188_830],
    'First 89 days of Q4 2025': [6, 4, 2, 4, 1, 1_512_000],
    'First 89 days of 2025': [3, 2, 1, 1, 0, 2_113_199],
  });
});
