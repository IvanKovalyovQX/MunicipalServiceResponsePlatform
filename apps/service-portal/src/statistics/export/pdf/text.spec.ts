import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { drawable, linesOf, widthOf } from './text.ts';
import { readFont } from './ttf.ts';

const font = readFont(readFileSync(new URL('font/Roboto-Regular-cut.ttf', import.meta.url)));

test('stage2-report-pdf AC-05 D-09: joined letters, spaces and signs that the font lacks', () => {
  expect('Парк и\u0306').toHaveLength(7);
  expect(drawable(font, 'Парк и\u0306')).toBe('Парк й');
  expect(drawable(font, 'a\tb\rc\nd')).toBe('a b c d');
  expect(drawable(font, 'Roads 🚧')).toBe('Roads \uFFFD');
  expect(drawable(font, '公园')).toBe('\uFFFD\uFFFD');
  expect(drawable(font, 'a\u0001b\uFFFEc\u200Fd')).toBe('a\uFFFDb\uFFFDc\uFFFDd');
  expect(drawable(font, 'б\u0301')).toBe('б\uFFFD');
  // The font has this old mark, but without a width of its own.
  expect(font.glyphOf(0x0483)).toBeDefined();
  expect(drawable(font, 'б\u0483')).toBe('б\uFFFD');
  expect(drawable(font, 'ґ є і ї ’ ʼ')).toBe('ґ є і ї ’ ʼ');
});

test('stage2-report-pdf AC-04 AC-05: lines are broken at spaces, and only a long word inside', () => {
  // `0` is 1151 of 2048 units wide: 5.06 pt in size 9.
  expect(widthOf(font, '0000000000', 9)).toBeCloseTo(50.58, 2);
  expect(linesOf(font, '0000 0000 0000', 9, 45)).toEqual(['0000 0000 ', '0000']);
  for (const space of ['\u00a0', '\u202f']) {
    expect(linesOf(font, `0000 0000${space}0000`, 9, 45)).toEqual(['0000 ', '0000\u00a00000']);
  }
  expect(linesOf(font, '00 0000000000 00', 9, 45)).toEqual(['00 ', '00000000', '00 00']);
  const word = 'Щ'.repeat(500);
  const lines = linesOf(font, word, 9, 116);
  expect(lines.length).toBeGreaterThan(20);
  expect(lines.join('')).toBe(word);
  expect(Math.max(...lines.map((line) => widthOf(font, line, 9)))).toBeLessThanOrEqual(116);
  expect(linesOf(font, '', 9, 45)).toEqual(['']);
});
