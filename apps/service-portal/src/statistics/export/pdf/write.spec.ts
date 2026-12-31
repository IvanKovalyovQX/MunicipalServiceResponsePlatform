import { afterEach, expect, test, vi } from 'vitest';
import { inputOf, january, named, numbered, withDepartments } from '../report-fixtures.ts';
import { documentOf } from './document.ts';
import { inOrderOf } from './expected.ts';
import { fontFile, linesOf, namesIn, pdfOf, tablesOf } from './pdf-test-kit.ts';
import { readPdf, type Node } from './pdf-reader.ts';
import { toPdf } from './write.ts';

const UUID = /[\da-f]{8}-[\da-f]{4}/i;
const LOCALES = ['en', 'uk'] as const;
afterEach(() => void vi.useRealTimers());

test.each(LOCALES)('stage2-report-pdf AC-01 ANL-06: the text of the file in %s', (locale) => {
  expect(linesOf(pdfOf(inputOf(january, locale), `january-${locale}`))).toEqual(inOrderOf(locale));
});

test('stage2-report-pdf AC-06 D-08: real letters of one embedded font', () => {
  const pdf = pdfOf(inputOf(january, 'uk'));
  const { name, file, widths, letters } = pdf.font;
  expect(name).toBe('/Roboto-Regular');
  expect(Buffer.from(file, 'latin1').equals(fontFile)).toBe(true);
  expect(pdf.raw.match(/\/FontFile2/g)).toHaveLength(1);
  expect(pdf.raw).not.toMatch(/\/XObject|\/Image/);
  // Typed from the font by hand, see `font.spec.ts`: `и`, `й`, `і`, `—`, `−`, `0`.
  const known = [
    [193, 'и', 577.15],
    [526, 'й', 577.15],
    [535, 'і', 243.16],
    [305, '—', 780.76],
    [317, '−', 571.78],
    [17, '0', 562.01],
  ] as const;
  for (const [glyph, letter, width] of known) {
    expect([glyph, letters.get(glyph), widths.get(glyph)]).toEqual([glyph, letter, width]);
  }
  const dash = pdf.pages.flatMap(({ texts }) => texts).find(({ text }) => text === '—');
  expect(dash?.glyphs).toEqual([305]);
});

test('stage2-report-pdf AC-03 ANL-07 D-08: its title and language, and nothing about anybody', () => {
  vi.useFakeTimers();
  const titles = {
    en: 'Statistics — Kyiv, January 2026',
    uk: 'Статистика — Київ, січень 2026 р.',
  };
  expect(JSON.stringify(january)).toMatch(UUID);
  for (const locale of LOCALES) {
    vi.setSystemTime('2026-03-30T12:05:00Z');
    const pdf = pdfOf(inputOf(january, locale));
    expect(pdf.title.replaceAll('\u00a0', ' ')).toBe(titles[locale]);
    expect(pdf.catalog.get('/Lang')).toBe(`(${locale})`);
    expect(pdf.raw).toContain('/DisplayDocTitle true');
    expect([...pdf.information.keys()]).toEqual(['/Title']);
    expect([...pdf.trailer.keys()]).toEqual(['/Size', '/Root', '/Info']);
    // Without the font, whose own records name its makers.
    const own = pdf.raw.replace(pdf.font.file, '');
    expect(own.length).toBeLessThan(pdf.raw.length - 40_000);
    expect(own).not.toMatch(
      /\/(Metadata|Annots|AcroForm|OpenAction|AA|JavaScript|JS|EmbeddedFiles|URI|Author|Creator|Producer|\w*Date|ID)\b/,
    );
    expect(own).not.toMatch(UUID);
    expect(linesOf(pdf).join()).not.toMatch(UUID);
    expect(pdf.size).toBeLessThanOrEqual(300_000);
    vi.setSystemTime('2027-01-01T00:00:00Z');
    expect(pdfOf(inputOf(january, locale)).raw).toBe(pdf.raw);
  }
});

test('stage2-report-pdf AC-03: a large city in 2 seconds and 1 MB', { timeout: 10_000 }, () => {
  const long = (name: string) => `${name} ${'з довгою назвою '.repeat(5)}`.slice(0, 80);
  const [districts, departments] = [numbered(100, 'Район'), numbered(50, 'Служба')];
  const summary = withDepartments(departments.map(long));
  const breakdown = summary.breakdown ?? { departments: [], alerts: [] };
  const input = inputOf(
    {
      ...summary,
      breakdown: {
        ...breakdown,
        districts: districts.map((name, index) => named(`district-${index}`, long(name))),
      },
    },
    'uk',
  );
  toPdf(documentOf(inputOf(january)), fontFile);
  const started = performance.now();
  const bytes = toPdf(documentOf(input), fontFile);
  const took = performance.now() - started;
  if (process.env.PDF_OUT) console.info(`${Math.round(took)} ms, ${bytes.length} bytes`);
  expect(took).toBeLessThan(2_000);
  expect(bytes.length).toBeLessThanOrEqual(1_000_000);
  const [, first, second] = tablesOf(readPdf(bytes));
  const names = (table: Node | undefined) =>
    table?.kids.slice(1).map((row) => row.kids[0]?.texts.join('').slice(0, 10).trim());
  expect(names(first)).toEqual(districts.map((name) => name.slice(0, 10)));
  expect(names(second)).toEqual(departments.map((name) => name.slice(0, 10)));
});

test('stage2-report-pdf AC-06 D-08: headings, texts and tables for a screen reader', () => {
  const pdf = pdfOf(inputOf(withDepartments(numbered(60))));
  expect(pdf.pages.length).toBeGreaterThan(2);
  expect(pdf.raw).toContain('/MarkInfo << /Marked true >>');
  expect(pdf.raw).not.toMatch(/pdfuaid/i);
  expect(pdf.tree.type).toBe('Document');
  expect(pdf.tree.kids.map(({ type }) => type)).toEqual([
    ...['H1', ...Array<string>(7).fill('P')],
    ...['H2', 'Table', 'H2', 'P', 'P', 'P', 'H2', 'Table', 'H2', 'Table'],
  ]);
  for (const { kids } of tablesOf(pdf)) {
    const [names, ...rows] = kids;
    expect(new Set(names?.kids.map(({ type, scope }) => `${type} ${scope}`))).toEqual(
      new Set(['TH Column']),
    );
    for (const row of rows) {
      const [first, ...values] = row.kids.map(({ type, scope }) => `${type} ${scope ?? ''}`);
      expect([row.type, first]).toEqual(['TR', 'TH Row']);
      expect(new Set(values)).toEqual(new Set(['TD ']));
    }
  }
  // The foot and the names of columns that were read before are not read again.
  const unread = pdf.pages.map(({ texts }) =>
    texts.filter(({ mark }) => mark === undefined).map(({ text }) => text),
  );
  const pages = pdf.pages.length;
  expect(unread[0]).toEqual(['Kyiv · January 2026', `Page 1 of ${pages}`]);
  expect(unread.at(-1)?.join('|')).toBe(
    `Department|Submitted|Resolved|Rejected, %|Average resolution |time|Resolved on time, %|Reopened, %|Overdue now|Kyiv · January 2026|Page ${pages} of ${pages}`,
  );
});

test('stage2-report-pdf AC-05 ANL-06 D-09: any name is a text', () => {
  const long = 'Щ'.repeat(80);
  const names = [
    ...['=1+1;"x"', 'A & <B>', ') Tj ET', long, 'Парк и\u0306', 'Roads 🚧', '公园'],
    ...['ґ є і ї ’ ʼ', 'one\ttwo', '\\) >> endobj'],
  ];
  const pdf = pdfOf(inputOf(withDepartments(names)), 'names');
  const read = namesIn(pdf);
  expect(read).toHaveLength(names.length);
  const city = { uk: 'Ки\u0306в\tA', en: 'Ки\u0306в\tA' };
  expect(pdfOf(inputOf(january, 'en', { cityName: city })).title).toContain('— Кйв A,');
  expect(new Set(read)).toEqual(
    new Set([
      ...['=1+1;"x"', 'A & <B>', ') Tj ET', long, 'Парк й', 'Roads \uFFFD', '\uFFFD\uFFFD'],
      ...['ґ є і ї ’ ʼ', 'one two', '\\) >> endobj'],
    ]),
  );
  const pieces = pdf.pages.flatMap(({ texts }) => texts).filter(({ text }) => /^Щ+$/.test(text));
  expect(pieces.length).toBeGreaterThan(2);
  for (const { x, width } of pieces) {
    expect(x).toBe(34);
    // The column is 124 pt wide, with 4 pt free on both sides.
    expect(x + width).toBeLessThanOrEqual(30 + 124 - 4 + 0.01);
  }
});
