import { expect, test } from 'vitest';
import {
  inNorth,
  inputOf,
  january,
  NORTH,
  plain,
  ROADS,
  roadsInNorth,
} from '../report-fixtures.ts';
import type { ReportInput } from '../report.ts';
import { documentOf, type Cell } from './document.ts';
import { inOrderOf } from './expected.ts';

const written = ({ text, note }: Cell) => plain(note === undefined ? text : `${text} / ${note}`);
/** Each text of the document as one line, and each row of a table with `|`. */
const linesFor = (input: ReportInput) =>
  documentOf(input).blocks.flatMap((block) => {
    if (block.kind === 'table') {
      const rows = block.rows.map((row) => row.map(written).join('|'));
      return [block.heading, block.columns.join('|'), ...rows];
    }
    if (block.kind === 'section') return [block.heading, block.value.text, block.value.note ?? ''];
    return [plain(block.text)];
  });
const before = (lines: readonly string[], text: string) => lines.slice(0, lines.indexOf(text));

test.each(['en', 'uk'] as const)(
  'stage2-report-pdf AC-01 ANL-06 D-03 D-05 D-06: the texts of the page from top to bottom in %s',
  (locale) => {
    // The answer has units above their threshold. They are not of the period, so not in the file.
    expect(january.breakdown?.alerts).toHaveLength(2);
    const lines = linesFor(inputOf(january, locale));
    expect(lines).toEqual(inOrderOf(locale));
    expect(lines.join()).not.toMatch(/threshold|поріг/i);
  },
);

test('stage2-report-pdf AC-02 ANL-06 ANL-08: the filters and what may be wrong with the figures', () => {
  const north = linesFor(inputOf(inNorth, 'en', { choice: { districtId: NORTH } }));
  expect(north).toContain('District: North');
  expect(north).not.toContain('By district');
  expect(north).toContain('By department');

  const both = linesFor(
    inputOf(roadsInNorth, 'en', { choice: { districtId: NORTH, departmentId: ROADS } }),
  );
  expect(both.slice(4, 6)).toEqual(['District: North', 'Department: Roads']);
  expect(both).not.toContain('By district');
  expect(both).not.toContain('By department');
  expect(both.at(-1)).toMatch(/^A transferred complaint counts/);

  const none = linesFor(inputOf(january, 'en', { choice: { departmentId: 'none' } }));
  expect(none).toContain('Department: No department');
  expect(none).toContain('By district');
  expect(none).not.toContain('By department');

  const withoutParts = linesFor(
    inputOf({ ...january, breakdown: null }, 'en', { choice: { districtId: NORTH } }),
  );
  expect(before(withoutParts, 'Figures').slice(4)).toEqual([
    'District: Name unavailable',
    'Department: All departments',
    'Data as of 30 March 2026 at 15:00',
    'File created 30 March 2026 at 15:05',
    'Districts and departments are temporarily unavailable.',
  ]);
  expect(withoutParts.join()).not.toMatch(/By d|transferred/);

  const unknown = linesFor(inputOf({ ...january, upToDateAt: null, history: 'INCOMPLETE' }));
  expect(before(unknown, 'Figures').slice(6)).toEqual([
    'File created 30 March 2026 at 15:05',
    'Update time is unknown. The figures may be out of date.',
    'Some data are missing. The figures may be incomplete.',
  ]);

  const stale = linesFor(inputOf(january, 'en', { isRefreshFailed: true }));
  expect(before(stale, 'Figures').at(-1)).toBe(
    'The latest refresh failed. These figures were read before it.',
  );

  const nameless = documentOf(inputOf(january, 'en', { cityName: null }));
  expect(nameless.blocks[1]).toEqual({ kind: 'text', text: 'City: Name unavailable' });
  expect(nameless.foot).toBe('Name unavailable · January 2026');
  expect(nameless.title).toBe('Statistics — Name unavailable, January 2026');
});
