import { expect, test } from 'vitest';
import { HELP_FILES } from './files.ts';
import { parseArticle, visibleText } from './markdown.ts';

const HEAD = ['---', 'slug: test', 'title: Title', 'roles: [EXECUTOR]', '---', '', '# Title', ''];
const parse = (...lines: string[]) => parseArticle('test.md', [...HEAD, ...lines, ''].join('\n'));
const words = (text: string) => [{ text, bold: false }];

test('stage1-help-portal AC-02 D-16: headings, paragraphs, lists, a table, bold and code are read', () => {
  const { head, blocks } = parse(
    ...['Two lines', 'of one paragraph.', '', '## Part', '', '### Smaller', ''],
    ...['- First', '- **Second** one', '', '1. One', '2. Two', ''],
    ...['| A | B |', '| --- | ----- |', '| **a** | b |'],
    ...['', '```bash', 'run <address> | "<name>" **x**', '', 'next', '```'],
  );
  expect(head).toEqual({ slug: 'test', title: 'Title', roles: '[EXECUTOR]' });
  expect(blocks).toEqual([
    { kind: 'paragraph', text: words('Two lines of one paragraph.') },
    { kind: 'heading', level: 2, text: 'Part' },
    { kind: 'heading', level: 3, text: 'Smaller' },
    {
      kind: 'list',
      ordered: false,
      items: [
        words('First'),
        [
          { text: 'Second', bold: true },
          { text: ' one', bold: false },
        ],
      ],
    },
    { kind: 'list', ordered: true, items: [words('One'), words('Two')] },
    {
      kind: 'table',
      head: [words('A'), words('B')],
      rows: [[[{ text: 'a', bold: true }], words('b')]],
    },
    // Everything inside is text, also what would be a sign elsewhere.
    { kind: 'code', text: 'run <address> | "<name>" **x**\n\nnext' },
  ]);
  expect(visibleText(blocks)).toContain('Second one\nOne\nTwo\nA\nB\na\nb\nrun <address>');
});

test.each([
  ['a link', ['See [this](https://example.invalid).'], 9],
  ['a link in a list', ['- Good', '- See [this](/help/routes)'], 10],
  ['a link in a table', ['| A |', '| --- |', '| [x](y) |'], 11],
  ['an image', ['![x](y.png)'], 9],
  ['an address', ['See https://example.invalid'], 9],
  ['inline code', ['Use `this`.'], 9],
  ['italics', ['An *important* word'], 9],
  ['other italics', ['An _important_ word'], 9],
  ['bold without an end', ['A **bold word'], 9],
  ['a quotation', ['Text', '> quoted'], 10],
  ['HTML', ['<b>x</b>'], 9],
  ['an entity', ['a&nbsp;b'], 9],
  ['a nested list', ['- One', '  - Two'], 10],
  ['an item of two lines', ['- One', 'more'], 10],
  ['other bullets', ['* One'], 9],
  ['wrong numbers', ['1. One', '3. Three'], 9],
  ['a deeper heading', ['#### Deep'], 9],
  ['a second title', ['Text', '', '# Another'], 11],
  ['a heading with signs', ['## A `b`'], 9],
  ['a line across', ['---'], 9],
  ['a table without a header', ['| A |', '| B |'], 9],
  ['a row that is too short', ['| A | B |', '| --- | --- |', '| a |'], 11],
  ['a row without an end', ['| A |', '| --- |', '| a'], 11],
  ['code without an end', ['```bash', 'x'], 9],
] as const)(
  'stage1-help-portal AC-10 D-16: %s is an error that names the file and the line',
  (_name, lines, line) => {
    expect(() => parse(...lines)).toThrow(`test.md:${line}: `);
  },
);

test.each([
  ['# Title', 'test.md:1: '],
  ['---\nslug: x\n# Title', 'test.md:1: '],
  ['---\nslug\n---\n\n# Title', 'test.md:2: '],
  ['---\ntitle: Title\n---\n\n# Other', 'test.md:5: '],
  ['---\ntitle: Title\n---\n\nText', 'test.md:4: '],
])('stage1-help-portal AC-10: a wrong beginning is an error: %j', (source, place) => {
  expect(() => parseArticle('test.md', source)).toThrow(place);
});

test('stage1-help-portal AC-NFR-01: every article in uk and en is parsed', () => {
  const files = Object.entries(HELP_FILES);
  expect(files).toHaveLength(32);
  for (const [file, source] of files) {
    const { blocks } = parseArticle(file.replace(/^(\.\.\/)+/, ''), source);
    expect(blocks.length, file).toBeGreaterThan(3);
    const shown = visibleText(blocks.filter(({ kind }) => kind !== 'code'));
    expect(shown, file).not.toMatch(/[#*|`<>]|---|roles:/);
  }
});
