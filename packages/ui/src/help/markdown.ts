/** Text with the parts in bold marked. */
export type Inline = readonly { readonly text: string; readonly bold: boolean }[];

export type Block =
  | { readonly kind: 'heading'; readonly level: 2 | 3; readonly text: string }
  | { readonly kind: 'paragraph'; readonly text: Inline }
  | { readonly kind: 'list'; readonly ordered: boolean; readonly items: readonly Inline[] }
  | { readonly kind: 'table'; readonly head: readonly Inline[]; readonly rows: readonly Inline[][] }
  | { readonly kind: 'code'; readonly text: string };

export interface ParsedArticle {
  readonly head: Readonly<Record<string, string>>;
  readonly blocks: readonly Block[];
}

/** What would be shown as a sign or lost. Bold is taken out before. */
const UNSUPPORTED = /[*`<\\[\]]|(?:^|\s)_\S|https?:\/\/|&#?\w+;/;
const isTableRow = (line: string) => line.startsWith('|') && line.endsWith('|');
const cellsOf = (line: string) =>
  line
    .slice(1, -1)
    .split('|')
    .map((cell) => cell.trim());

/**
 * Reads the part of Markdown that help articles use. Anything else is an error that names the
 * place, so that it is found by a test and not by a reader.
 */
export function parseArticle(file: string, source: string): ParsedArticle {
  const lines = source.split(/\r?\n/);
  const fail = (index: number, reason: string): never => {
    throw new Error(`${file}:${index + 1}: ${reason}`);
  };
  const inline = (text: string, index: number): Inline => {
    const parts = text.split('**');
    if (parts.length % 2 === 0 || parts.some((part) => UNSUPPORTED.test(part))) {
      fail(index, `this syntax is not supported: ${text}`);
    }
    return parts
      .map((part, place) => ({ text: part, bold: place % 2 === 1 }))
      .filter((part) => part.text !== '');
  };

  if (lines[0] !== '---') fail(0, 'front matter is missing');
  const end = lines.indexOf('---', 1);
  if (end < 0) fail(0, 'front matter has no end');
  const head: Record<string, string> = Object.fromEntries(
    lines.slice(1, end).map((line, index) => {
      const at = line.indexOf(': ');
      if (at < 0) fail(index + 1, 'a field needs a name and a value');
      return [line.slice(0, at), line.slice(at + 2).trim()];
    }),
  );

  const blocks: Block[] = [];
  let hasTitle = false;
  let index = end + 1;
  const line = () => lines[index] ?? '';
  /** The next lines for which the condition holds. */
  const take = (isPart: (text: string) => boolean) => {
    const start = index;
    while (index < lines.length && isPart(line())) index += 1;
    return lines.slice(start, index).map((text, offset) => ({ text, at: start + offset }));
  };

  const BULLET = /^- (?=\S)/;
  const NUMBER = /^\d+\. (?=\S)/;
  const isPlain = (text: string) =>
    text !== '' && !BULLET.test(text) && !NUMBER.test(text) && !/^(?:#|\||```)/.test(text);

  while (index < lines.length) {
    const text = line();
    const start = index;
    if (text === '') {
      index += 1;
    } else if (text.startsWith('#')) {
      index += 1;
      const [, marks = '', words = ''] = /^(#{1,3}) (\S.*)$/.exec(text) ?? [];
      if (words === '') fail(start, 'only #, ## and ### headings are supported');
      if (UNSUPPORTED.test(words)) fail(start, `this syntax is not supported: ${words}`);
      if (marks === '#') {
        if (hasTitle || blocks.length > 0) fail(start, 'only the first heading can have one #');
        if (words !== head.title) fail(start, 'the first heading differs from the title');
        hasTitle = true;
      } else {
        blocks.push({ kind: 'heading', level: marks === '##' ? 2 : 3, text: words });
      }
    } else if (text.startsWith('```')) {
      if (!/^```\w*$/.test(text)) fail(start, 'this code block is not supported');
      index += 1;
      const code = take((next) => next !== '```');
      if (index >= lines.length) fail(start, 'the code block has no end');
      index += 1;
      blocks.push({ kind: 'code', text: code.map((part) => part.text).join('\n') });
    } else if (text.startsWith('|')) {
      const [first, rule, ...rows] = take((next) => next.startsWith('|')).map(
        ({ text: row, at }) => {
          if (!isTableRow(row)) fail(at, 'a table row must end with |');
          return { cells: cellsOf(row), at };
        },
      );
      if (!first || !rule?.cells.every((cell) => /^-{3,}$/.test(cell))) {
        return fail(start, 'a table needs a header row');
      }
      for (const { cells, at } of [rule, ...rows]) {
        if (cells.length !== first.cells.length) fail(at, 'the row has another number of cells');
      }
      const read = ({ cells, at }: typeof first) => cells.map((cell) => inline(cell, at));
      blocks.push({ kind: 'table', head: read(first), rows: rows.map(read) });
    } else if (BULLET.test(text) || NUMBER.test(text)) {
      const mark = BULLET.test(text) ? BULLET : NUMBER;
      const items = take((next) => mark.test(next));
      if (mark === NUMBER && items.some((item, place) => parseInt(item.text) !== place + 1)) {
        fail(start, 'the numbers of a list must go 1, 2, 3');
      }
      if (index < lines.length && isPlain(line())) {
        fail(index, 'an item of a list must be one line, without a nested list');
      }
      blocks.push({
        kind: 'list',
        ordered: mark === NUMBER,
        items: items.map((item) => inline(item.text.replace(mark, ''), item.at)),
      });
    } else {
      const parts = take(isPlain);
      for (const part of parts) {
        if (/^(?:\s|>|[-=+]|~~~|\d+\))/.test(part.text)) {
          fail(part.at, `this syntax is not supported: ${part.text}`);
        }
      }
      blocks.push({ kind: 'paragraph', text: inline(parts.map((p) => p.text).join(' '), start) });
    }
  }
  if (!hasTitle) fail(end + 1, 'the heading with the title is missing');
  return { head, blocks };
}

const plain = (text: Inline) => text.map((part) => part.text).join('');

/** What a reader sees, without signs. */
export const visibleText = (blocks: readonly Block[]): string =>
  blocks
    .flatMap((block) => {
      if (block.kind === 'heading' || block.kind === 'code') return [block.text];
      if (block.kind === 'paragraph') return [plain(block.text)];
      return block.kind === 'list'
        ? block.items.map(plain)
        : [block.head, ...block.rows].flat().map(plain);
    })
    .join('\n');
