import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createI18n } from '@msrp/i18n';
import { expect, test } from 'vitest';
import { readFont } from './ttf.ts';

const read = (name: string) => readFileSync(new URL(`font/${name}`, import.meta.url));
const file = read('Roboto-Regular-cut.ttf');

/** By `ttx` and by CoreText from the committed file, never by the code that is tested. */
const GLYPHS: readonly (readonly [letter: string, glyph: number, units: number])[] = [
  [' ', 1, 508],
  ['0', 17, 1151],
  ['%', 6, 1500],
  ['A', 34, 1336],
  ['W', 56, 1817],
  ['и', 193, 1182],
  ['й', 526, 1182],
  ['ї', 536, 507],
  ['ґ', 257, 913],
  ['є', 212, 1102],
  ['і', 535, 498],
  ['ʼ', 540, 410],
  ['’', 307, 410],
  ['—', 305, 1599],
  ['–', 304, 1344],
  ['−', 317, 1171],
  ['\uFFFD', 319, 2101],
];

test('stage2-report-pdf AC-03 AC-05 NFR-01: the committed font, its licence and its letters', () => {
  expect(file.length).toBeLessThanOrEqual(100_000);
  // The records of the font are in UTF-16, and `swap16` makes them readable here.
  const text = Buffer.from(file).swap16().toString('utf16le');
  expect(text).toContain('Copyright 2011 The Roboto Project Authors');
  expect(text).toContain('SIL Open Font License, Version 1.1');
  expect(read('OFL.txt').toString()).toMatch(
    /^Copyright 2011 The Roboto Project Authors[^]*SIL OPEN FONT LICENSE Version 1\.1/,
  );
  expect(read('README.md').toString()).toContain(createHash('sha256').update(file).digest('hex'));

  const font = readFont(file);
  const texts = (['en', 'uk'] as const).map((locale) =>
    JSON.stringify(createI18n(locale).getResource(locale, 'translation', 'statistics')),
  );
  expect(texts[1]).toContain('Прострочені');
  const letters = new Set([...texts.join(''), ...'ґҐєЄіІїЇ’ʼ—–−№«»·\uFFFD']);
  const missing = [...letters].filter((it) => font.glyphOf(it.codePointAt(0) ?? 0) === undefined);
  expect(missing).toEqual([]);
});

test('stage2-report-pdf AC-06: glyphs and widths are those of the font, and nothing else is a font', () => {
  const font = readFont(file);
  for (const [letter, glyph, units] of GLYPHS) {
    expect([letter, font.glyphOf(letter.codePointAt(0) ?? 0)]).toEqual([letter, glyph]);
    expect(font.widthOf(glyph)).toBeCloseTo((units * 1000) / 2048, 6);
  }
  expect(font.glyphOf(0x516c)).toBeUndefined();
  const html = new TextEncoder().encode('<!doctype html><html><body>MSRP</body></html>');
  for (const wrong of [html, new Uint8Array(), file.subarray(0, 20_000)]) {
    expect(() => readFont(wrong)).toThrow();
  }
});
