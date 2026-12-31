import { expect, test } from 'vitest';
import {
  CITY_FIGURES,
  OVERDUE_NOW,
  PAIR_FIGURES,
  SCOPE_FIGURES,
} from '../../test/fixtures/reference-dataset.ts';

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

test('stage2-statistics-breakdown AC-01 AC-02 (expected values only): the document says what they do', () => {
  const at = (title: string) =>
    Object.fromEntries(Object.entries(SCOPE_FIGURES).map(([it, rows]) => [it, rows.get(title)]));
  const nothing = [0, 0, 0, 0, 0, 0];
  expect(at('January 2026')).toEqual({
    ...{ North: [2, 1, 0, 0, 0, 1_209_630], South: [1, 2, 1, 1, 0, 5_443_199] },
    ...{ Roads: [2, 2, 1, 1, 0, 1_814_429], Lighting: [1, 1, 0, 0, 0, 4_838_400] },
    ...{ Parks: nothing, 'No department': nothing },
  });
  expect(at('March 2026')).toEqual({
    ...{ North: [4, 0, 0, 0, 0, 0], South: [4, 1, 0, 0, 1, 4_320_000] },
    ...{ Roads: [4, 0, 0, 0, 0, 0], Lighting: [3, 1, 0, 0, 1, 4_320_000] },
    ...{ Parks: nothing, 'No department': [1, 0, 0, 0, 0, 0] },
  });
  expect(at('Q1 2026 and year 2026').Lighting).toEqual([6, 3, 0, 1, 1, 9_374_401]);
  expect(at('First 89 days of Q4 2025').Lighting).toEqual([2, 2, 0, 2, 0, 1_080_000]);
  expect(at('Q4 2025')['No department']).toEqual([1, 0, 1, 0, 0, 0]);
  for (const rows of Object.values(SCOPE_FIGURES)) {
    expect([...rows.keys()].toSorted()).toEqual([...CITY_FIGURES.keys()].toSorted());
  }
  expect(Object.fromEntries(PAIR_FIGURES.get('January 2026') ?? [])).toEqual({
    'North, Roads': [1, 1, 0, 0, 0, 1_209_630],
    'South, Roads': [1, 1, 1, 1, 0, 604_799],
    'North, Lighting': [1, 0, 0, 0, 0, 0],
    'South, Lighting': [0, 1, 0, 0, 0, 4_838_400],
    'North, No department': nothing,
  });
  expect(Object.fromEntries(PAIR_FIGURES.get('March 2026') ?? [])).toEqual({
    'North, Roads': [1, 0, 0, 0, 0, 0],
    'South, Roads': [3, 0, 0, 0, 0, 0],
    'North, Lighting': [2, 0, 0, 0, 0, 0],
    'South, Lighting': [1, 1, 0, 0, 1, 4_320_000],
    'North, No department': [1, 0, 0, 0, 0, 0],
  });
  expect(Object.fromEntries(OVERDUE_NOW)).toEqual({
    ...{ City: [3, 10], North: [2, 4], South: [1, 6], Roads: [1, 5], Lighting: [1, 4] },
    ...{ Parks: [0, 0], 'No department': [1, 1], 'North, Roads': [0, 1], 'South, Roads': [1, 4] },
    ...{ 'North, Lighting': [1, 2], 'South, Lighting': [0, 2], 'North, No department': [1, 1] },
  });
});
