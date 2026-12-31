import { linesOf, type Cell, type Report } from './report.ts';

/** Without it a spreadsheet program does not read Ukrainian letters. */
const UTF8_MARK = '\uFEFF';
/** What such a program expects with Ukrainian settings, whatever the language of the portal. */
const [SEPARATOR, DECIMAL_POINT] = [';', ','];
const LINE_END = '\r\n';

/** A text that begins like this would be run as a formula. */
const FORMULA = /^[=+\-@\t\r]/;

function textCell(text: string): string {
  const safe = FORMULA.test(text) ? `'${text}` : text;
  return /[;"\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

function cellOf(cell: Cell): string {
  if (cell === null) return '';
  if (typeof cell === 'string') return textCell(cell);
  return cell.value.toFixed(cell.decimals).replace('.', DECIMAL_POINT);
}

export function toCsv(report: Report): Uint8Array<ArrayBuffer> {
  const lines = linesOf(report).map((line) => line.map(cellOf).join(SEPARATOR) + LINE_END);
  return new TextEncoder().encode(UTF8_MARK + lines.join(''));
}
