import type { Pdf } from '../export/pdf/pdf-reader.ts';
import { cellsOf } from '../export/sheet-reader.ts';
import { plain } from '../export/report-fixtures.ts';

/** For the tests: the figures in a saved file, in the shape of `Expected`. */

/** The names of the columns and the rows of the table, from the text of a CSV file. */
export function csvTable(text: string): string[] {
  const lines = plain(text).split('\r\n');
  const start = lines.indexOf('') + 1;
  const end = lines.indexOf('', start);
  if (start === 0 || end === -1) throw new Error('There is no table between two empty lines');
  return lines.slice(start, end);
}

/** The same from a sheet: numbers are written as CSV does, and no cell is an empty text. */
export function sheetTable(sheet: string): string[] {
  const cells = cellsOf(sheet);
  const last = Math.max(...[...cells.keys()].map((place) => Number(place.slice(1))));
  const lines = Array.from({ length: last }, (_, index) =>
    [...'ABCDEFGHIJKLMN'].map((column) => cells.get(`${column}${index + 1}`) ?? ''),
  );
  const start = lines.findIndex((line) => line.every((cell) => cell === '')) + 1;
  const end = lines.findIndex((line, index) => index > start && line.every((it) => it === ''));
  if (start === 0 || end === -1) throw new Error('There is no table between two empty lines');
  return lines.slice(start, end).map((line) => line.map(String).join(';'));
}
/** A number in XLSX has no format, so `25,0` of CSV is `25` there. */
export const asInSheet = (cells: readonly string[]) =>
  cells
    .map((cell) => (/^-?\d+,\d$/.test(cell) ? String(Number(cell.replace(',', '.'))) : cell))
    .join(';');

/** Without the explanation of a metric, which is the second text of its cell. */
export function pdfFigures({ tree }: Pdf) {
  const [figures = [], ...parts] = tree.kids
    .filter(({ type }) => type === 'Table')
    .map(({ kids }) =>
      kids.slice(1).map((row) => row.kids.map(({ texts }) => plain(texts[0] ?? ''))),
    );
  const headings = tree.kids.flatMap(({ type }, index) => (type === 'H2' ? [index] : []));
  // The second section is the one about this moment, and its share is the line below.
  const overdue = plain(tree.kids[(headings[1] ?? -2) + 1]?.texts.join('') ?? '');
  return { figures, overdue, parts };
}
