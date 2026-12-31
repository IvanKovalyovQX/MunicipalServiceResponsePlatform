import { plain } from './report-fixtures.ts';

const SIGNS: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&amp;': '&' };
const unescaped = (text: string) =>
  plain(text.replace(/&(?:lt|gt|quot|amp);/g, (sign) => SIGNS[sign] ?? sign));

/**
 * For the tests: cells by reference. Whatever is not read here fails, so nothing can hide in the
 * sheet.
 */
export function cellsOf(sheet: string): Map<string, string | number> {
  const cells = new Map<string, string | number>();
  const data = /<sheetData>(.*)<\/sheetData>/s.exec(sheet)?.[1] ?? '';
  const rest = data.replace(/<row r="(\d+)">(.*?)<\/row>/gs, (_, row: string, content: string) =>
    content.replace(
      /<c r="([A-Z])(\d+)"(?:><v>(-?[\d.]+)<\/v>| t="inlineStr"><is><t xml:space="preserve">([^<]*)<\/t><\/is>)<\/c>/g,
      (_cell, column: string, own: string, value?: string, text?: string) => {
        if (own !== row) throw new Error(`The cell ${column}${own} is in row ${row}`);
        cells.set(column + row, value === undefined ? unescaped(text ?? '') : Number(value));
        return '';
      },
    ),
  );
  if (rest !== '') throw new Error(`Not a cell: ${rest.slice(0, 200)}`);
  return cells;
}
