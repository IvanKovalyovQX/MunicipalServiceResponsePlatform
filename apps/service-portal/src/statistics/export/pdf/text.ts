import type { Font } from './ttf.ts';

const MISSING = '\uFFFD';
/** Drawn as spaces, but a line is not broken at them. */
const NO_BREAK = /[\u00a0\u202f]/;

/** With joined letters, and in one line. */
export const joined = (text: string) => text.normalize('NFC').replace(/[\t\r\n]/g, ' ');

/** A text with the letters of the font only. What it lacks becomes one visible sign (P-9). */
export const drawable = (font: Font, text: string): string =>
  Array.from(joined(text), (letter) => {
    if (NO_BREAK.test(letter)) return '\u00a0';
    // A mark that did not join would be drawn over the letter beside it.
    const isDrawn =
      !/\p{M}/u.test(letter) && font.glyphOf(letter.codePointAt(0) ?? 0) !== undefined;
    return isDrawn ? letter : MISSING;
  }).join('');

/** The numbers of the glyphs of a drawable text, each with the letter that it shows. */
export const glyphsOf = (font: Font, text: string): { glyph: number; letter: string }[] =>
  Array.from(text.replaceAll('\u00a0', ' '), (letter) => {
    const glyph = font.glyphOf(letter.codePointAt(0) ?? 0);
    if (glyph === undefined) throw new Error('The font does not have this letter');
    return { glyph, letter };
  });

export const widthOf = (font: Font, text: string, size: number): number =>
  glyphsOf(font, text).reduce((sum, { glyph }) => sum + font.widthOf(glyph), 0) * (size / 1000);

/** A word that is wider than the line is broken between letters. */
function broken(font: Font, word: string, size: number, width: number): string[] {
  const lines: string[] = [];
  let [line, used] = ['', 0];
  for (const letter of word) {
    const own = widthOf(font, letter, size);
    if (line !== '' && used + own > width) {
      lines.push(line);
      [line, used] = ['', 0];
    }
    line += letter;
    used += own;
  }
  return [...lines, line];
}

/**
 * The lines of a text. Nothing of it is lost: a space at the end of a line stays there, and only
 * its width is not counted.
 */
export function linesOf(font: Font, text: string, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of drawable(font, text).match(/[^ ]+ *| +/g) ?? []) {
    if (widthOf(font, (line + word).trimEnd(), size) <= width) line += word;
    else {
      if (line !== '') lines.push(line);
      const parts = broken(font, word.trimEnd(), size, width);
      line = (parts.pop() ?? '') + word.slice(word.trimEnd().length);
      lines.push(...parts);
    }
  }
  return [...lines, line];
}
