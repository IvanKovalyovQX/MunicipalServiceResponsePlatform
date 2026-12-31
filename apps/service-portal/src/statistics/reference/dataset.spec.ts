import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { readDataset } from './dataset.ts';

const DOCUMENT = readFileSync(
  new URL('../../../../../docs/specs/stage2-facts/reference-dataset.md', import.meta.url),
  'utf8',
);

/** Typed by hand, as in the API tests, so that the reader is not trusted alone. */
test('stage2-reference-match AC-05 ANL-01 ANL-02: the document is read as it is written', () => {
  const { figures, overdue, before } = readDataset(DOCUMENT);
  expect(figures('January 2026', 'City')).toEqual([3, 3, 1, 1, 0, 6_652_829]);
  expect(figures('Year 2025', 'City')).toEqual([10, 9, 3, 7, 3, 10_317_597]);
  expect(figures('Q1 2026 and year 2026', 'Lighting')).toEqual([6, 3, 0, 1, 1, 9_374_401]);
  expect(figures('First 89 days of 2025', 'South')).toEqual([1, 0, 1, 0, 0, 0]);
  expect(figures('Q4 2025', 'No department')).toEqual([1, 0, 1, 0, 0, 0]);
  expect(figures('January 2026', 'South, Roads')).toEqual([1, 1, 1, 1, 0, 604_799]);
  expect(figures('March 2026', 'South, Parks')).toEqual([0, 0, 0, 0, 0, 0]);
  const scopes = ['City', 'Parks', 'No department', 'South, Roads', 'South, No department'];
  expect(scopes.map(overdue)).toEqual([
    ...[[3, 10] as const, [0, 0] as const, [1, 1] as const],
    ...[[1, 4] as const, [0, 0] as const],
  ]);
  const periods = ['January 2026', 'Q4 2025', 'Year 2025', 'March 2026', 'Q1 2026', 'Year 2026'];
  expect(periods.map(before)).toEqual([
    ...['December 2025', 'Q3 2025', 'Year 2024', 'February 2026'],
    ...['First 89 days of Q4 2025', 'First 89 days of 2025'],
  ]);
});

test('stage2-reference-match AC-05: what the document does not have is an error, not a zero', () => {
  const { figures, overdue, before } = readDataset(DOCUMENT);
  expect(() => figures('December 2025', 'North, Roads')).toThrow('North, Roads in December 2025');
  expect(() => figures('Q4 2025', 'South, Parks')).toThrow('South, Parks in Q4 2025');
  expect(() => figures('April 2026', 'Parks')).toThrow('Parks in April 2026');
  expect(() => overdue('East')).toThrow('overdue complaints of East');
  expect(() => before('Q3 2025')).toThrow('no figures of ""');
});

const NORTH = '| North | 2: C11 C13 | 1: C11.1 | 0/1 | 1209630/1 | 0/1 | 0/1 |\n';
test.each([
  ['a count', '3: C11 C12 C13 | 3:', '4: C11 C12 C13 | 3:', 'names other complaints'],
  [
    'a count together with its complaints',
    '| City | 3: C14 C19 C20 |',
    '| City | 4: C14 C19 C20 C21 |',
    'North + South is not City in February 2026',
  ],
  [
    'a pair together with its complaints',
    '| South, Roads | 3: C23 C25 C26 |',
    '| South, Roads | 2: C23 C25 |',
    'South, Roads + South, Lighting is not South in March 2026',
  ],
  ['a share', '1/3: C12.1', '2/3: C12.1', 'names other complaints'],
  ['a sum of seconds', '6652829/3', '6652830/3', 'has another sum'],
  ['a row that is gone', NORTH, '', 'other rows in January 2026'],
  ['a row that is there twice', NORTH, NORTH + NORTH, 'a row is there twice'],
  ['an empty cell', '| North | 2: C11 C13 |', '| North | |', 'no count in ""'],
  [
    'a cell that is gone',
    '| 1209630/1 | 0/1 | 0/1 |\n| South',
    '| 1209630/1 | 0/1 |\n| South',
    '5',
  ],
  ['a table that is gone', '**February 2026**', 'February 2026', 'other rows in No department'],
  ['overdue now', '| C14 C15 C18 | 3/10 |', '| C14 C15 | 3/10 |', '3/10 instead of 2/10'],
  ['other columns', '| On time | Reopened |', '| Reopened | On time |', 'other columns in January'],
  ['other columns of overdue now', '| Active | Overdue |', '| Overdue | Active |', 'other columns'],
  ['the words about Parks', '**Parks (P):**', '**Parks:**', 'other words'],
])('stage2-reference-match AC-05: a changed document is refused, %s', (_, from, to, message) => {
  expect(DOCUMENT).toContain(from);
  expect(() => readDataset(DOCUMENT.replace(from, to))).toThrow(message);
});
