/**
 * Reads the PDF files of the portal in tests. It is written from the format and not from the
 * writer, uses nothing of it, and refuses what a strict viewer could refuse.
 */
type Dictionary = ReadonlyMap<string, Value>;
interface Ref {
  readonly ref: number;
}
type Value = number | string | Ref | Dictionary | readonly Value[];
interface Stored {
  readonly value: Value;
  readonly stream?: string;
}
export interface PlacedText {
  readonly text: string;
  readonly glyphs: readonly number[];
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly width: number;
  /** Absent for what is not read out. */
  readonly mark?: number;
}
export interface Node {
  readonly type: string;
  readonly scope?: string;
  /** Lines of one size are one text. */
  readonly texts: readonly string[];
  /** The pages that it is on, from 1. */
  readonly pages: readonly number[];
  readonly kids: readonly Node[];
}

function check(condition: unknown, problem: string): asserts condition {
  if (!condition) throw new Error(`Wrong PDF: ${problem}`);
}

const TOKEN = /\s*(<<|>>|\[|\]|<[\dA-F]*>|\([^()\\]*\)|\/[^\s/<>[\]()]+|[^\s/<>[\]()]+)/y;
function tokensOf(text: string): string[] {
  const tokens: string[] = [];
  TOKEN.lastIndex = 0;
  const end = text.trimEnd().length;
  while (TOKEN.lastIndex < end) {
    const found = TOKEN.exec(text);
    check(found?.[1], `cannot read ${text.slice(0, 80)}`);
    tokens.push(found[1]);
  }
  return tokens;
}
const isDictionary = (value: Value | undefined): value is Dictionary => value instanceof Map;
const isRef = (value: Value | undefined): value is Ref =>
  typeof value === 'object' && 'ref' in value;
const listOf = (value: Value | undefined): readonly Value[] => {
  check(Array.isArray(value), 'a list is missing');
  return value as readonly Value[];
};
const numberOf = (value: Value | undefined): number => {
  check(typeof value === 'number', 'a number is missing');
  return value;
};
const stringOf = (value: Value | undefined): string => {
  check(typeof value === 'string', 'a string is missing');
  return value;
};

function valueOf(tokens: string[]): Value {
  const token = tokens.shift();
  check(token !== undefined, 'a value is missing');
  if (token === '<<') {
    const entries = new Map<string, Value>();
    while (tokens[0] !== '>>') {
      const name = tokens.shift() ?? '';
      check(name.startsWith('/') && !entries.has(name), `the name ${name}`);
      entries.set(name, valueOf(tokens));
    }
    tokens.shift();
    return entries;
  }
  if (token === '[') {
    const items: Value[] = [];
    while (tokens[0] !== ']') items.push(valueOf(tokens));
    tokens.shift();
    return items;
  }
  if (tokens[1] === 'R' && /^\d+$/.test(token)) {
    tokens.splice(0, 2);
    return { ref: Number(token) };
  }
  return /^-?\d+(\.\d+)?$/.test(token) ? Number(token) : token;
}

/** The objects by their addresses in the table at the end. */
function objectsOf(raw: string) {
  const start = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(raw)?.[1]);
  check(raw.startsWith('%PDF-1.7\n') && raw.startsWith('xref\n0 ', start), 'its beginning or end');
  const count = Number(/\d+/.exec(raw.slice(start + 7))?.[0]);
  const table = raw.indexOf('\n', start + 7) + 1;
  const stored = new Map<number, Stored>();
  for (let id = 1; id < count; id += 1) {
    const line = raw.slice(table + id * 20, table + id * 20 + 20);
    check(/^\d{10} 00000 n \n$/.test(line), `the address of object ${id}`);
    const at = Number(line.slice(0, 10));
    check(raw.startsWith(`${id} 0 obj\n`, at), `object ${id} is not at its address`);
    const from = at + `${id} 0 obj\n`.length;
    const [streamAt, endAt] = [raw.indexOf('\nstream\n', from), raw.indexOf('\nendobj\n', from)];
    if (streamAt === -1 || streamAt > endAt) {
      stored.set(id, { value: valueOf(tokensOf(raw.slice(from, endAt))) });
    } else {
      const value = valueOf(tokensOf(raw.slice(from, streamAt)));
      check(isDictionary(value), 'a stream without entries');
      const [first, length] = [streamAt + 8, numberOf(value.get('/Length'))];
      check(raw.startsWith('\nendstream\nendobj\n', first + length), `the length of ${id}`);
      stored.set(id, { value, stream: raw.slice(first, first + length) });
    }
  }
  const trailer = valueOf(tokensOf(raw.slice(raw.indexOf('trailer\n', start) + 8)));
  check(isDictionary(trailer) && trailer.get('/Size') === count, 'its trailer');
  return { stored, trailer };
}

const codesOf = (hexadecimal: string) =>
  (hexadecimal.slice(1, -1).match(/.{4}/g) ?? []).map((code) => Number.parseInt(code, 16));
const lettersOf = (hexadecimal: string) => String.fromCharCode(...codesOf(hexadecimal));

export function readPdf(bytes: Uint8Array) {
  const raw = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  const { stored, trailer } = objectsOf(raw);
  const storedAt = (value: Value | undefined): Stored => {
    check(isRef(value), 'a reference is missing');
    const found = stored.get(value.ref);
    check(found, `object ${value.ref} is missing`);
    return found;
  };
  const at = (value: Value | undefined): Dictionary => {
    const found = isRef(value) ? storedAt(value).value : value;
    check(isDictionary(found), 'entries are missing');
    return found;
  };
  const catalog = at(trailer.get('/Root'));
  const information = at(trailer.get('/Info'));
  const pageRefs = listOf(at(catalog.get('/Pages')).get('/Kids'));

  const fontOf = (page: Dictionary) => {
    const fonts = at(at(page.get('/Resources')).get('/Font'));
    check(fonts.size === 1, 'more than one font');
    const font = at([...fonts.values()][0]);
    const glyphs = at(listOf(font.get('/DescendantFonts'))[0]);
    const measures = listOf(glyphs.get('/W'));
    const widths = new Map<number, number>();
    for (let index = 0; index < measures.length; index += 2) {
      widths.set(numberOf(measures[index]), numberOf(listOf(measures[index + 1])[0]));
    }
    const letters = new Map<number, string>();
    const map = storedAt(font.get('/ToUnicode')).stream ?? '';
    for (const [, glyph = '', letter = ''] of map.matchAll(/^(<\w{4}>) (<\w+>)$/gm)) {
      if (glyph !== '<0000>') letters.set(codesOf(glyph)[0] ?? 0, lettersOf(letter));
    }
    const file = storedAt(at(glyphs.get('/FontDescriptor')).get('/FontFile2')).stream ?? '';
    return { name: font.get('/BaseFont'), widths, letters, file };
  };

  const pages = pageRefs.map((page) => {
    const entries = at(page);
    const { widths, letters } = fontOf(entries);
    const texts: PlacedText[] = [];
    const operands: Value[] = [];
    let [size, x, y] = [0, 0, 0];
    let within: { mark?: number } | undefined;
    const tokens = tokensOf(storedAt(entries.get('/Contents')).stream ?? '');
    const run = (operator: string) => {
      const [first, second] = operands;
      if (operator === 'BDC' || operator === 'BMC') {
        check(!within, 'marks inside marks');
        within = operator === 'BDC' ? { mark: numberOf(at(second).get('/MCID')) } : {};
      } else if (operator === 'EMC') within = undefined;
      else if (operator === 'Tf') size = numberOf(second);
      else if (operator === 'Td') [x, y] = [numberOf(first), numberOf(second)];
      else if (operator === 'Tj') {
        check(within && typeof first === 'string', 'a text outside marks');
        const glyphs = codesOf(first);
        const text = glyphs.map((glyph) => {
          const letter = letters.get(glyph);
          check(letter !== undefined && widths.has(glyph), `glyph ${glyph} is not described`);
          return letter;
        });
        const width = glyphs.reduce((sum, glyph) => sum + (widths.get(glyph) ?? 0), 0);
        texts.push({
          ...within,
          text: text.join(''),
          glyphs,
          x,
          y,
          size,
          width: (width * size) / 1000,
        });
      } else check(['BT', 'ET', 'm', 'l', 'S', 'G', 'w'].includes(operator), operator);
      operands.length = 0;
    };
    while (tokens.length > 0) {
      const next = tokens[0] ?? '';
      if (/^[A-Za-z]+$/.test(next)) run(tokens.shift() ?? '');
      else operands.push(valueOf(tokens));
    }
    const [, , width, height] = listOf(entries.get('/MediaBox'));
    return {
      width: numberOf(width),
      height: numberOf(height),
      texts,
      parents: entries.get('/StructParents'),
    };
  });

  // The tree, and the way back to it from each text.
  const root = at(catalog.get('/StructTreeRoot'));
  const ways = listOf(at(root.get('/ParentTree')).get('/Nums'));
  let found = 0;
  const nodeOf = (own: Value, parent: Value): Node => {
    const entries = at(own);
    check(isRef(parent) && isRef(own), 'a part of the tree without a number');
    const up = entries.get('/P');
    check(isRef(up) && up.ref === parent.ref, 'the parent of a part of the tree');
    const texts: string[] = [];
    const on = new Set<number>();
    const kids: Node[] = [];
    let last: number | undefined;
    for (const kid of listOf(entries.get('/K'))) {
      if (isRef(kid)) {
        kids.push(nodeOf(kid, own));
        continue;
      }
      const [page, mark] = [at(kid).get('/Pg'), at(kid).get('/MCID')];
      const index = pageRefs.findIndex((it) => isRef(it) && isRef(page) && it.ref === page.ref);
      const text = pages[index]?.texts.find((it) => it.mark === mark);
      check(text, 'a mark of the tree is not on its page');
      const way = listOf(ways[2 * index + 1])[numberOf(mark)];
      check(isRef(way) && way.ref === own.ref, 'the way back from a text');
      found += 1;
      if (text.size === last) texts.push((texts.pop() ?? '') + text.text);
      else texts.push(text.text);
      last = text.size;
      on.add(index + 1);
    }
    const attributes = entries.get('/A');
    const scope = attributes && at(attributes).get('/Scope');
    return {
      ...{ type: stringOf(entries.get('/S')).slice(1), texts, pages: [...on], kids },
      ...(typeof scope === 'string' && { scope: scope.slice(1) }),
    };
  };
  const top = root.get('/K');
  const parentOfTop = catalog.get('/StructTreeRoot');
  check(top !== undefined && parentOfTop !== undefined, 'no tree');
  const tree = nodeOf(top, parentOfTop);
  const marked = pages.flatMap(({ texts }) => texts).filter(({ mark }) => mark !== undefined);
  check(marked.length === found, 'a marked text is not in the tree');

  const first = pageRefs[0];
  check(first !== undefined, 'no page');
  return {
    ...{ raw, catalog, information, trailer, pages, tree, font: fontOf(at(first)) },
    title: lettersOf(stringOf(information.get('/Title'))).slice(1),
  };
}
export type Pdf = ReturnType<typeof readPdf>;
