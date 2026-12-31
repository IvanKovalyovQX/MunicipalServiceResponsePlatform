import { expect, test } from 'vitest';
import {
  inputOf,
  january,
  NORTH,
  numbered,
  ROADS,
  roadsInNorth,
  withDepartments,
} from '../report-fixtures.ts';
import type { Block } from './document.ts';
import { layoutOf } from './layout.ts';
import { fontFile, namesIn, pdfOf, tablesOf } from './pdf-test-kit.ts';
import type { Pdf } from './pdf-reader.ts';
import { readFont } from './ttf.ts';

const ASCENT = 1900 / 2048;
const DESCENT = 500 / 2048;
const NAMES = {
  en: 'Department Submitted Resolved Rejected, % Average resolution time Resolved on time, % Reopened, % Overdue now',
  uk: 'Служба Подано Вирішено Відхилено, % Середній час вирішення Вирішено вчасно, % Повторно відкрито, % Прострочені зараз',
};

/** All text is on the paper with its margins, is not too small and does not cover other text. */
function expectTidy(pdf: Pdf) {
  for (const { width, height, texts } of pdf.pages) {
    expect([width, height]).toEqual([841.89, 595.28]);
    const boxes = texts.map(({ text, x, y, size, width: wide }) => {
      expect(size).toBeGreaterThanOrEqual(8);
      // A space at the end of a line is not seen.
      const right = x + wide - ((text.length - text.trimEnd().length) * 508 * size) / 2048;
      return { text, left: x, right, top: y + ASCENT * size, bottom: y - DESCENT * size };
    });
    for (const [index, box] of boxes.entries()) {
      expect(box.left).toBeGreaterThanOrEqual(30);
      expect(box.right).toBeLessThanOrEqual(811.89 + 0.01);
      expect(box.bottom).toBeGreaterThanOrEqual(30 - 0.01);
      expect(box.top).toBeLessThanOrEqual(565.28 + 0.01);
      const covered = boxes
        .slice(index + 1)
        .filter((it) => it.left < box.right && box.left < it.right)
        .filter((it) => it.bottom < box.top - 0.01 && box.bottom < it.top - 0.01);
      expect([box.text, covered.map(({ text }) => text)]).toEqual([box.text, []]);
    }
  }
}

test.each(['en', 'uk'] as const)(
  'stage2-report-pdf AC-04 D-04: 60 departments over several pages in %s',
  (locale) => {
    // Two lines each, so that a row could be divided.
    const names = numbered(60, 'Department with a longer name');
    const pdf = pdfOf(inputOf(withDepartments(names), locale), `sixty-${locale}`);
    const count = pdf.pages.length;
    expect(count).toBeGreaterThan(2);
    expectTidy(pdf);
    expect(namesIn(pdf)).toEqual(names);
    const [, , departments] = tablesOf(pdf);
    const pagesOf = departments?.kids.map((row) => new Set(row.kids.flatMap((it) => it.pages)));
    expect(pagesOf?.every((pages) => pages.size === 1)).toBe(true);
    const started = Math.min(...(pagesOf?.[0] ?? []));
    expect(new Set(pagesOf?.flatMap((pages) => [...pages])).size).toBe(count - started + 1);
    pdf.pages.forEach(({ texts }, index) => {
      const top = texts.slice(0, 13).map(({ text }) => text.trim());
      if (index + 1 > started) expect(top.join(' ').startsWith(NAMES[locale])).toBe(true);
      const foot = texts.slice(-2).map(({ text }) => text);
      expect(foot).toEqual(
        locale === 'en'
          ? ['Kyiv · January 2026', `Page ${index + 1} of ${count}`]
          : ['Київ · січень 2026 р.', `Сторінка ${index + 1} з ${count}`],
      );
    });
  },
);

test('stage2-report-pdf AC-04 AC-05: one page, and a long name of the city at its foot', () => {
  const choice = { districtId: NORTH, departmentId: ROADS };
  const one = pdfOf(inputOf(roadsInNorth, 'en', { choice }));
  expect(one.pages).toHaveLength(1);
  expect(one.pages[0]?.texts.at(-1)?.text).toBe('Page 1 of 1');
  expectTidy(one);

  const name = 'Місто '.repeat(84).trim();
  const long = pdfOf(inputOf(january, 'uk', { cityName: { uk: name, en: name } }), 'long-city');
  expectTidy(long);
  for (const { texts } of long.pages) {
    const foot = texts.filter(({ mark }) => mark === undefined).map(({ text }) => text);
    expect(foot.join('')).toContain(`${name} · січень 2026 р.`);
  }
});

test('stage2-report-pdf AC-05 D-04: a row that no page can hold is divided between its lines', () => {
  const name = 'Довга назва служби, '.repeat(100);
  expect(name).toHaveLength(2000);
  const pdf = pdfOf(inputOf(withDepartments(['Alpha', name, 'Omega'])), 'tall-row');
  expectTidy(pdf);
  expect(new Set(namesIn(pdf))).toEqual(new Set(['Alpha', name, 'Omega']));
  const row = tablesOf(pdf)[2]?.kids.find(({ kids }) => kids[0]?.texts[0]?.startsWith('Довга'));
  expect(row?.kids[0]?.pages.length).toBeGreaterThan(1);
  for (const page of row?.kids[0]?.pages.slice(1) ?? []) {
    const top = pdf.pages[page - 1]?.texts.slice(0, 13).map(({ text }) => text.trim());
    expect(top?.join(' ').startsWith(NAMES.en)).toBe(true);
  }
});

test('stage2-report-pdf AC-04 AC-05: a divided row begins where it has place, wherever that is', () => {
  const tall = 'Довга назва служби, '.repeat(100);
  for (let count = 20; count <= 32; count += 1) {
    for (const lines of [1, 2]) {
      const before = numbered(count, lines === 1 ? 'A' : 'A department with a longer name');
      const [first = '', ...others] = before;
      const names = [`${first} and still a longer name of a department`, ...others];
      // In English the Cyrillic name is the last one.
      const pdf = pdfOf(inputOf(withDepartments([...names, tall])));
      expectTidy(pdf);
      expect(namesIn(pdf)).toEqual([...names, tall]);
    }
  }
});

test('stage2-report-pdf AC-04 D-04: a heading is never alone at the end of a page', () => {
  const font = readFont(fontFile);
  const text = (value: string): Block => ({ kind: 'text', text: value });
  const last: Record<string, readonly [Block, readonly string[]]> = {
    table: [
      {
        ...{ kind: 'table', heading: 'Heading', columns: ['Column'], widths: [100] },
        rows: [[{ text: 'First', note: 'About' }], [{ text: 'Second' }]],
      },
      ['Heading', 'Column', 'First', 'About'],
    ],
    section: [
      { kind: 'section', heading: 'Heading', value: { text: 'Value', note: 'Note' } },
      ['Heading', 'Value', 'Note'],
    ],
  };
  for (const [block, together] of Object.values(last)) {
    const places = Array.from({ length: 61 }, (_, lines) => {
      const filler = Array.from({ length: lines }, (__, index) => text(`Line ${index}`));
      const { pages } = layoutOf(
        {
          ...{ title: '', locale: 'en', foot: 'Foot', blocks: [...filler, block] },
          pageOf: (page, count) => `${page} of ${count}`,
        },
        font,
      );
      const on = together.map((it) =>
        pages.findIndex(({ pieces }) => pieces.some((piece) => piece.element && piece.text === it)),
      );
      expect(new Set(on).size).toBe(1);
      // The foot has one line of 8 pt above the margin, and nothing runs into it.
      const read = pages.flatMap(({ pieces }) => pieces.filter((piece) => piece.element));
      expect(Math.min(...read.map(({ y, size }) => y - DESCENT * size))).toBeGreaterThan(40.4);
      return on[0];
    });
    expect([places[0], places.at(-1)]).toEqual([0, 1]);
  }
});
