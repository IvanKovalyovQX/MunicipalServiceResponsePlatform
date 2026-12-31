import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { toCsv } from './csv.ts';
import { hostileInput, inNorth, inputOf, january, NORTH, plain } from './report-fixtures.ts';
import { linesOf, reportOf, type ReportInput } from './report.ts';
import { toXlsx } from './xlsx.ts';
import { readZip } from './zip-reader.ts';

const PARTS = [
  '[Content_Types].xml',
  '_rels/.rels',
  'xl/workbook.xml',
  'xl/_rels/workbook.xml.rels',
  'xl/worksheets/sheet1.xml',
];
const partsOf = (input: ReportInput) =>
  new Map(
    readZip(toXlsx(reportOf(input))).map(({ name, bytes }) => [
      name,
      new TextDecoder('utf-8', { fatal: true }).decode(bytes),
    ]),
  );
const sheetOf = (input: ReportInput) => partsOf(input).get('xl/worksheets/sheet1.xml') ?? '';

const SIGNS: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&amp;': '&' };
const unescaped = (text: string) =>
  plain(text.replace(/&(?:lt|gt|quot|amp);/g, (sign) => SIGNS[sign] ?? sign));

/** Cells by reference. Whatever is not read here fails, so nothing can hide in the sheet. */
function cellsOf(sheet: string): Map<string, string | number> {
  const cells = new Map<string, string | number>();
  const data = /<sheetData>(.*)<\/sheetData>/s.exec(sheet)?.[1] ?? '';
  const rest = data.replace(/<row r="(\d+)">(.*?)<\/row>/gs, (_, row: string, content: string) =>
    content.replace(
      /<c r="([A-Z])(\d+)"(?:><v>(-?[\d.]+)<\/v>| t="inlineStr"><is><t xml:space="preserve">([^<]*)<\/t><\/is>)<\/c>/g,
      (_cell, column: string, own: string, value?: string, text?: string) => {
        expect(own).toBe(row);
        cells.set(column + row, value === undefined ? unescaped(text ?? '') : Number(value));
        return '';
      },
    ),
  );
  expect(rest).toBe('');
  return cells;
}

/** Checked by programs of this computer that know nothing of our writer. */
function expectSound(input: ReportInput) {
  const folder = mkdtempSync(join(tmpdir(), 'msrp-xlsx-'));
  try {
    const file = join(folder, 'report.xlsx');
    writeFileSync(file, toXlsx(reportOf(input)));
    execFileSync('unzip', ['-tq', file]);
    const parts = join(folder, 'parts');
    mkdirSync(parts);
    execFileSync('unzip', ['-q', file, '-d', parts]);
    for (const part of PARTS) execFileSync('xmllint', ['--noout', join(parts, part)]);
  } finally {
    rmSync(folder, { recursive: true });
  }
}

const REPORTS = [
  { what: 'January in Ukrainian', input: inputOf(january, 'uk'), sheet: 'Статистика' },
  {
    what: 'a district in English',
    input: inputOf(inNorth, 'en', { choice: { districtId: NORTH } }),
    sheet: 'Statistics',
  },
];

test.each(REPORTS)(
  'stage2-report-export AC-07 ANL-06 R-4: a sound file with one sheet, $what',
  ({ input, sheet }) => {
    const parts = partsOf(input);
    expect([...parts.keys()]).toEqual(PARTS);
    expect(parts.get('xl/workbook.xml')?.match(/<sheet [^>]*name="([^"]*)"/g)).toHaveLength(1);
    expect(parts.get('xl/workbook.xml')).toContain(`<sheet name="${sheet}"`);
    expectSound(input);
  },
);

test.each(REPORTS)(
  'stage2-report-export AC-07 ANL-06: the cells of the CSV, $what',
  ({ input }) => {
    const cells = cellsOf(sheetOf(input));
    const csv = plain(new TextDecoder().decode(toCsv(reportOf(input)))).split('\r\n');
    const expected = new Map<string, string | number>();
    for (const [index, line] of csv.slice(0, -1).entries()) {
      for (const [column, text] of line.split(';').entries()) {
        if (text === '') continue;
        const value = /^-?\d+(?:,\d)?$/.test(text) ? Number(text.replace(',', '.')) : text;
        expected.set(`${'ABCDEFGHIJKLMN'[column]}${index + 1}`, value);
      }
    }
    expect(cells.size).toBeGreaterThan(80);
    expect(cells).toEqual(expected);
  },
);

test('stage2-report-export AC-07 ANL-06 D-04: numbers are numbers, and no figure is no cell', () => {
  const cells = cellsOf(sheetOf(inputOf(january, 'uk')));
  // Line 9 is empty, line 10 has the names of the columns.
  expect([...cells.keys()].filter((place) => /\D9$/.test(place))).toEqual([]);
  expect([cells.get('A11'), cells.get('F11'), cells.get('I13')]).toEqual(['Показники', 25, -66.7]);
  expect(['L12', 'M12', 'N12', 'L13'].filter((place) => cells.has(place))).toEqual([]);
  expect(sheetOf(inputOf(january, 'uk'))).toContain('<c r="F11"><v>25</v></c>');
});

test('stage2-report-export AC-06 ANL-06 N-1: every name is text, and the file stays sound', () => {
  const sheet = sheetOf(hostileInput);
  expect(sheet).not.toContain('<f');
  const cells = cellsOf(sheet);
  expect(cells.get('B2')).toBe('=Kyiv');
  const names = [...cells].filter(([place]) => /^B1[4-9]$|^B2[0-3]$/.test(place));
  expect(names.map(([, name]) => name).sort()).toEqual(
    [
      ...['A & <B>', '=1+1;"x"', '+48', '@home', '-Snow (inactive)', 'odd\uFFFDname'],
      ...['\tTab', 'a=1', 'a_x005F_x0041_b', 'low\uFFFD'],
    ].sort(),
  );
  expect(sheet).toContain('A &amp; &lt;B&gt;');
  expect(sheet).toContain('=1+1;&quot;x&quot;');
  expect([cells.get('H13'), cells.get('I13')]).toEqual([-2, -66.7]);
  expectSound(hostileInput);
});

test('stage2-report-export AC-08 ANL-07 N-3: no part names a person or holds an ID', () => {
  const input = inputOf(january);
  expect(linesOf(reportOf(input)).length).toBeGreaterThan(15);
  const parts = partsOf(input);
  expect([...parts.keys()]).toEqual(PARTS);
  const all = [...parts.values()].join('');
  expect(all).not.toMatch(/docProps|creator|lastModifiedBy|@|[\da-f]{8}-[\da-f]{4}/i);
});
