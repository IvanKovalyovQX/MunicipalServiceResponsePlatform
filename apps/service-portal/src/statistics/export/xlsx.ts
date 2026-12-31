import { linesOf, type Cell, type Line, type Report } from './report.ts';
import { zip } from './zip.ts';

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const OFFICE = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

/** What XML 1.0 does not allow, half of a pair included. */
const NOT_XML = /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu;
const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };

const textOf = (value: string) =>
  value
    .replace(NOT_XML, '\uFFFD')
    // Excel reads "_x0041_" as "A" unless its first sign is written in the same way.
    .replace(/_(?=x[\dA-Fa-f]{4}_)/g, '_x005F_')
    .replace(/[&<>"]/g, (sign) => ESCAPES[sign] ?? sign);

/** A text is never a formula here, whatever it begins with. */
function cellOf(cell: Cell, place: string): string {
  if (cell === null) return '';
  if (typeof cell !== 'string') return `<c r="${place}"><v>${cell.value}</v></c>`;
  return `<c r="${place}" t="inlineStr"><is><t xml:space="preserve">${textOf(cell)}</t></is></c>`;
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
function rowOf(line: Line, index: number): string {
  if (line.length === 0) return '';
  const row = index + 1;
  const cells = line.map((cell, column) => cellOf(cell, `${LETTERS[column]}${row}`));
  return `<row r="${row}">${cells.join('')}</row>`;
}

const widths = (columns: number) =>
  `<cols><col min="1" max="1" width="20" customWidth="1"/><col min="2" max="2" width="32" customWidth="1"/>` +
  `<col min="3" max="${columns}" width="16" customWidth="1"/></cols>`;

/** One sheet and no more parts than Excel needs: none of them holds an author (ANL-07). */
export function toXlsx(report: Report): Uint8Array<ArrayBuffer> {
  const rows = linesOf(report).map(rowOf).join('');
  return zip([
    {
      name: '[Content_Types].xml',
      content:
        `${HEAD}<Types xmlns="${PACKAGE}/content-types">` +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        `<Override PartName="/xl/workbook.xml" ContentType="${TYPE}.sheet.main+xml"/>` +
        `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="${TYPE}.worksheet+xml"/></Types>`,
    },
    {
      name: '_rels/.rels',
      content:
        `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">` +
        `<Relationship Id="rId1" Type="${OFFICE}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      name: 'xl/workbook.xml',
      content:
        `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${OFFICE}"><sheets>` +
        `<sheet name="${textOf(report.title)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      content:
        `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">` +
        `<Relationship Id="rId1" Type="${OFFICE}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    },
    {
      name: 'xl/worksheets/sheet1.xml',
      content:
        `${HEAD}<worksheet xmlns="${MAIN}">${widths(report.columns.length)}` +
        `<sheetData>${rows}</sheetData></worksheet>`,
    },
  ]);
}
