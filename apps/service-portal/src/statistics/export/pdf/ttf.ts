/** What the PDF writer needs to know about the committed TrueType font. */
export interface Font {
  /** The whole file, as it goes into the PDF. */
  readonly bytes: Uint8Array;
  /** The number of the glyph, or nothing if the font has no such letter. */
  readonly glyphOf: (codePoint: number) => number | undefined;
  /** In thousandths of the type size, as all measures here. */
  readonly widthOf: (glyph: number) => number;
  readonly ascent: number;
  readonly descent: number;
  readonly capHeight: number;
  readonly box: readonly number[];
}

const TRUE_TYPE = 0x00010000;
const WINDOWS_UNICODE = 0x00030001;

/** Letters to glyphs, from a table of segments (format 4). */
function lettersOf(view: DataView, cmap: number): Map<number, number> {
  const count = view.getUint16(cmap + 2);
  const records = Array.from({ length: count }, (_, index) => cmap + 4 + index * 8);
  const record = records.find((at) => view.getUint32(at) === WINDOWS_UNICODE);
  if (record === undefined) throw new Error('The font has no table of letters');
  const start = cmap + view.getUint32(record + 4);
  if (view.getUint16(start) !== 4) throw new Error('The table of letters has another format');
  const size = view.getUint16(start + 6);
  const ends = start + 14;
  const starts = ends + size + 2;
  const letters = new Map<number, number>();
  for (let at = 0; at < size; at += 2) {
    const [first, last] = [view.getUint16(starts + at), view.getUint16(ends + at)];
    const delta = view.getUint16(starts + size + at);
    const offsetAt = starts + 2 * size + at;
    const offset = view.getUint16(offsetAt);
    for (let code = first; code <= last && code < 0xffff; code += 1) {
      const listed = offset && view.getUint16(offsetAt + offset + 2 * (code - first));
      const glyph = offset && !listed ? 0 : ((offset ? listed : code) + delta) & 0xffff;
      if (glyph) letters.set(code, glyph);
    }
  }
  return letters;
}

/** Throws on everything that is not such a font, for example on a page of HTML. */
export function readFont(bytes: Uint8Array): Font {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 12 || view.getUint32(0) !== TRUE_TYPE) throw new Error('Not a font');
  const tables = new Map<string, number>();
  for (let index = 0; index < view.getUint16(4); index += 1) {
    const at = 12 + index * 16;
    const [start, length] = [view.getUint32(at + 8), view.getUint32(at + 12)];
    if (start + length > bytes.byteLength) throw new Error('The font is not complete');
    tables.set(String.fromCharCode(...bytes.subarray(at, at + 4)), start);
  }
  const table = (name: string) => {
    const at = tables.get(name);
    if (at === undefined) throw new Error(`The font has no table ${name}`);
    return at;
  };
  const [head, hhea, hmtx, os2] = [table('head'), table('hhea'), table('hmtx'), table('OS/2')];
  const units = view.getUint16(head + 18);
  const scaled = (at: number) => (view.getInt16(at) * 1000) / units;
  const letters = lettersOf(view, table('cmap'));
  const measured = view.getUint16(hhea + 34);
  return {
    bytes,
    glyphOf: (codePoint) => letters.get(codePoint),
    // The glyphs after the last measure have the same one.
    widthOf: (glyph) => (view.getUint16(hmtx + 4 * Math.min(glyph, measured - 1)) * 1000) / units,
    ascent: scaled(hhea + 4),
    descent: scaled(hhea + 6),
    capHeight: scaled(os2 + 88),
    box: [36, 38, 40, 42].map((at) => scaled(head + at)),
  };
}
