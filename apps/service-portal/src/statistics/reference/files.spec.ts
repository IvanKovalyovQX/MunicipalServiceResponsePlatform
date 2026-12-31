import { readFileSync } from 'node:fs';
import type { Locale } from '@msrp/i18n';
import { expect, test } from 'vitest';
import { toCsv } from '../export/csv.ts';
import { pdfOf } from '../export/pdf/pdf-test-kit.ts';
import { inputOf } from '../export/report-fixtures.ts';
import { reportOf } from '../export/report.ts';
import { toXlsx } from '../export/xlsx.ts';
import { readZip } from '../export/zip-reader.ts';
import {
  answerFor,
  choiceOf,
  PERIOD_IDS,
  scopeOf,
  WITH_PAIRS,
  type Department,
  type District,
  type Filter,
  type PeriodId,
} from './answers.ts';
import { readDataset } from './dataset.ts';
import { COLUMNS, expectedFor } from './expected.ts';
import { asInSheet, csvTable, pdfFigures, sheetTable } from './read-back.ts';

const dataset = readDataset(
  readFileSync(
    new URL('../../../../../docs/specs/stage2-facts/reference-dataset.md', import.meta.url),
    'utf8',
  ),
);
const LOCALES = ['en', 'uk'] as const;

/** The figures in the three files that the portal makes. */
function filesOf(id: PeriodId, filter: Filter, locale: Locale) {
  const input = inputOf(answerFor(dataset, id, filter), locale, { choice: choiceOf(filter) });
  const report = reportOf(input);
  const sheet = readZip(toXlsx(report)).find(({ name }) => name === 'xl/worksheets/sheet1.xml');
  return {
    csv: csvTable(new TextDecoder().decode(toCsv(report))),
    xlsx: sheetTable(new TextDecoder().decode(sheet?.bytes)),
    pdf: pdfFigures(pdfOf(input)),
  };
}

/** `rows` is how many the table has, so that an empty comparison cannot pass. */
function expectMatch(id: PeriodId, filter: Filter, locale: Locale, rows: number) {
  const { csv, xlsx, pdf } = filesOf(id, filter, locale);
  const { sheet, figures, overdue, parts } = expectedFor(dataset, id, filter, locale);
  const [columns, ...lines] = csv;
  const [names, ...sheetLines] = xlsx;
  expect([columns, names]).toEqual([COLUMNS[locale], COLUMNS[locale]]);
  expect(lines).toHaveLength(rows);
  expect(sheetLines).toHaveLength(rows);
  // With both filters the document has the first of the rows only (O-2).
  expect(lines.slice(0, sheet.length)).toEqual(sheet.map((cells) => cells.join(';')));
  expect(sheetLines.slice(0, sheet.length)).toEqual(sheet.map(asInSheet));
  expect(figures).toHaveLength(6);
  const width = figures[0]?.length;
  expect(pdf.figures.map((row) => row.slice(0, width))).toEqual(figures);
  expect(pdf.overdue).toBe(overdue);
  expect(pdf.parts).toEqual(parts);
  expect(3 + pdf.parts.flat().length).toBe(rows);
}

test.each(PERIOD_IDS.flatMap((id) => LOCALES.map((locale) => ({ id, locale }))))(
  'stage2-reference-match AC-01 ANL-01 ANL-02 ANL-06 LIF-11: the files of $id in $locale',
  ({ id, locale }) => {
    // Three of the city, two districts, and four departments with "No department".
    expectMatch(id, {}, locale, 9);
  },
);

/** Typed from the criterion, so that the rules of the expected values are not trusted alone. */
test('stage2-reference-match AC-01 ANL-06: the values of the criterion for the first quarter', () => {
  const { csv, xlsx, pdf } = filesOf('2026-Q1', {}, 'en');
  expect(pdf.figures).toEqual([
    ['Submitted', '14', '6', '+8'],
    ['Resolved', '5', '4', '+1'],
    ['Rejected, %', '28.6% (2 of 7)', '33.3% (2 of 6)', '−4.7 pp'],
    ['Average resolution time', '25 d 22 h', '4 d 9 h', '+21 d 13 h'],
    ['Resolved on time, %', '40.0% (2 of 5)', '100.0% (4 of 4)', '−60.0 pp'],
    ['Reopened, %', '20.0% (1 of 5)', '25.0% (1 of 4)', '−5.0 pp'],
  ]);
  expect(pdf.overdue).toBe('30.0% (3 of 10)');
  expect(csv.slice(1, 4)).toEqual([
    'Figures;Selected period;14;5;2;28,6;622;2;40,0;1;20,0;10;3;30,0',
    'Figures;Period before;6;4;2;33,3;105;4;100,0;1;25,0;;;',
    'Figures;Difference;8;1;0;-4,7;517;-2;-60,0;0;-5,0;;;',
  ]);
  expect(xlsx.slice(1, 4)).toEqual([
    'Figures;Selected period;14;5;2;28.6;622;2;40;1;20;10;3;30',
    'Figures;Period before;6;4;2;33.3;105;4;100;1;25;;;',
    'Figures;Difference;8;1;0;-4.7;517;-2;-60;0;-5;;;',
  ]);
});

const DISTRICTS: readonly District[] = ['North', 'South'];
const DEPARTMENTS: readonly Department[] = ['Roads', 'Lighting', 'Parks', 'No department'];
const casesOf = (filters: readonly Filter[]) =>
  WITH_PAIRS.flatMap((id) => filters.map((filter) => ({ id, filter, scope: scopeOf(filter) })));

test.each(
  casesOf([
    ...DISTRICTS.map((district) => ({ district })),
    ...DEPARTMENTS.map((department) => ({ department })),
  ]),
)('stage2-reference-match AC-02 ANL-01 ANL-06: the files of $id for $scope', ({ id, filter }) => {
  for (const locale of LOCALES) expectMatch(id, filter, locale, filter.district ? 7 : 5);
});

test.each(
  casesOf(DISTRICTS.flatMap((district) => DEPARTMENTS.map((it) => ({ district, department: it })))),
)('stage2-reference-match AC-02 ANL-01 ANL-06: the files of $id for $scope', ({ id, filter }) => {
  for (const locale of LOCALES) expectMatch(id, filter, locale, 3);
});

test('stage2-reference-match AC-02 ANL-06: the values of the criterion for South with Lighting', () => {
  const { csv, xlsx, pdf } = filesOf(
    '2026-03',
    { district: 'South', department: 'Lighting' },
    'en',
  );
  expect(pdf.figures.map((row) => row.slice(0, 2))).toEqual([
    ['Submitted', '1'],
    ['Resolved', '1'],
    ['Rejected, %', '0.0% (0 of 1)'],
    ['Average resolution time', '50 d'],
    ['Resolved on time, %', '0.0% (0 of 1)'],
    ['Reopened, %', '100.0% (1 of 1)'],
  ]);
  expect([pdf.overdue, pdf.parts]).toEqual(['0.0% (0 of 2)', []]);
  expect(csv[1]).toBe('Figures;Selected period;1;1;0;0,0;1200;0;0,0;1;100,0;2;0;0,0');
  expect(xlsx[1]).toBe('Figures;Selected period;1;1;0;0;1200;0;0;1;100;2;0;0');
});
