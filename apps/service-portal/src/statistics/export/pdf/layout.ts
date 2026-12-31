import type { Block, Cell, ReportDocument, Table } from './document.ts';
import { drawable, linesOf, widthOf } from './text.ts';
import type { Font } from './ttf.ts';

/** A4 landscape, in points from the lower left corner (specification 4.5). */
export const PAGE = { width: 841.89, height: 595.28 };
const MARGIN = 30;
const WIDTH = PAGE.width - 2 * MARGIN;
/** Between which places the lines between rows go. */
export const RULE = { from: MARGIN, to: PAGE.width - MARGIN };
const SIZES = { title: 16, heading: 12, text: 9, note: 8 };
const PADDING = 4;
const LINE = 1.3;
const heightOf = (size: number) => size * LINE;

/** A part of the document as a screen reader finds it. */
export interface Element {
  readonly type: 'H1' | 'H2' | 'P' | 'Table' | 'TR' | 'TH' | 'TD';
  readonly scope?: 'Column' | 'Row';
  readonly parts: Element[];
}
export interface Piece {
  readonly text: string;
  readonly x: number;
  /** Of the line that the letters stand on. */
  readonly y: number;
  readonly size: number;
  /** Absent for what is not read out: the foot and repeated names of columns. */
  readonly element?: Element;
}
export interface Page {
  readonly pieces: Piece[];
  /** The heights of the lines between rows. */
  readonly rules: number[];
}
export interface Layout {
  readonly pages: readonly Page[];
  readonly elements: readonly Element[];
}

interface TextLine {
  readonly text: string;
  readonly size: number;
}
interface Row {
  readonly cells: readonly (readonly TextLine[])[];
  readonly elements: readonly (Element | undefined)[];
  /** The heights of its lines, one below another. */
  readonly heights: readonly number[];
}
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const rowHeight = ({ heights }: Pick<Row, 'heights'>) => sum(heights) + PADDING;

/** Puts the blocks on pages. */
export function layoutOf({ blocks, foot, pageOf }: ReportDocument, font: Font): Layout {
  const wrapped = (text: string, size: number, width = WIDTH): TextLine[] =>
    linesOf(font, text, size, width).map((line) => ({ text: line, size }));
  const cellLines = ({ text, note }: Cell, width = WIDTH) => [
    ...wrapped(text, SIZES.text, width),
    ...(note === undefined ? [] : wrapped(note, SIZES.note, width)),
  ];

  // The foot is the same on each page, but for the number. Its place is kept for a long one.
  const numberWidth = widthOf(font, drawable(font, pageOf(9999, 9999)), SIZES.note);
  const footLines = wrapped(foot, SIZES.note, WIDTH - numberWidth - 20);
  const footTop = MARGIN + footLines.length * heightOf(SIZES.note);
  const bottom = footTop + 8;

  const pages: Page[] = [];
  const elements: Element[] = [];
  const top = PAGE.height - MARGIN;
  let y = top;
  let page: Page;
  const newPage = () => {
    page = { pieces: [], rules: [] };
    pages.push(page);
    y = top;
  };
  newPage();
  const room = () => y - bottom;
  /** Starts a page if this much does not fit here. */
  const keep = (height: number) => {
    if (height > room() && y < top) newPage();
  };
  const gap = (height: number) => {
    if (y < top) y -= height;
  };
  /** The letters stand in the middle of the height of a line. */
  const baseline = (lineTop: number, size: number) =>
    lineTop - (heightOf(size) + ((font.ascent + font.descent) * size) / 1000) / 2;
  const put = ({ text, size }: TextLine, x: number, lineTop: number, element?: Element) => {
    if (text === '') return;
    page.pieces.push({ text, x, y: baseline(lineTop, size), size, ...(element && { element }) });
  };
  const element = (type: Element['type'], within = elements, scope?: Element['scope']) => {
    const made: Element = { type, parts: [], ...(scope && { scope }) };
    within.push(made);
    return made;
  };
  const write = (lines: readonly TextLine[], owner: Element) => {
    for (const line of lines) {
      keep(heightOf(line.size));
      put(line, MARGIN, y, owner);
      y -= heightOf(line.size);
    }
  };
  const linesHeight = (lines: readonly TextLine[]) => sum(lines.map(({ size }) => heightOf(size)));

  const rowOf = (cells: Row['cells'], owners: Row['elements']): Row => {
    const count = Math.max(...cells.map((lines) => lines.length));
    const heights = Array.from({ length: count }, (_, index) =>
      heightOf(Math.max(...cells.map((lines) => lines[index]?.size ?? 0))),
    );
    return { cells, elements: owners, heights };
  };
  /** Some lines of a row, from one to another. */
  const partOf = (row: Row, from: number, to: number): Row => ({
    ...row,
    cells: row.cells.map((lines) => lines.slice(from, to)),
    heights: row.heights.slice(from, to),
  });
  const putRow = (row: Row, widths: readonly number[]) => {
    let x = MARGIN + PADDING;
    row.cells.forEach((lines, column) => {
      let lineTop = y - PADDING / 2;
      lines.forEach((line, index) => {
        put(line, x, lineTop, row.elements[column]);
        lineTop -= row.heights[index] ?? 0;
      });
      x += widths[column] ?? 0;
    });
    y -= rowHeight(row);
    page.rules.push(y);
  };

  const putTable = ({ heading, columns, widths, rows }: Table) => {
    const inside = (column: number) => (widths[column] ?? 0) - 2 * PADDING;
    const title = wrapped(heading, SIZES.heading);
    const names = columns.map((text, column) => wrapped(text, SIZES.text, inside(column)));
    const bodies = rows.map((cells) =>
      cells.map((cell, column) => cellLines(cell, inside(column))),
    );
    const nameHeight = rowHeight(rowOf(names, []));
    const first = bodies[0] ? rowHeight(rowOf(bodies[0], [])) : 0;
    gap(12);
    keep(linesHeight(title) + PADDING + nameHeight + first);
    write(title, element('H2'));
    y -= PADDING;
    const table = element('Table');
    const line = element('TR', table.parts);
    putRow(
      rowOf(
        names,
        names.map(() => element('TH', line.parts, 'Column')),
      ),
      widths,
    );
    const continued = () => {
      newPage();
      // It was read already.
      putRow(rowOf(names, []), widths);
    };
    bodies.forEach((cells, index) => {
      const own = element('TR', table.parts);
      const owners = cells.map((_, column) =>
        column === 0 ? element('TH', own.parts, 'Row') : element('TD', own.parts),
      );
      let rest = rowOf(cells, owners);
      // The first row stays with the heading, which has taken the page that it needs.
      const fitsAlone = rowHeight(rest) <= top - nameHeight - bottom;
      if (rowHeight(rest) > room() && fitsAlone && index > 0) continued();
      // Only a row that no page can hold is divided, between its lines.
      let isFresh = false;
      while (rowHeight(rest) > room() && rest.heights.length > 1) {
        // A new page takes one line in any case, so that this ends.
        let count = isFresh ? 1 : 0;
        while (rowHeight(partOf(rest, 0, count + 1)) <= room()) count += 1;
        if (count > 0) putRow(partOf(rest, 0, count), widths);
        isFresh = true;
        rest = partOf(rest, count, rest.heights.length);
        continued();
      }
      putRow(rest, widths);
    });
  };

  const putBlock = (block: Block) => {
    if (block.kind === 'table') putTable(block);
    else if (block.kind === 'section') {
      const heading = wrapped(block.heading, SIZES.heading);
      const { text, note } = block.value;
      gap(12);
      keep(linesHeight([...heading, ...cellLines(block.value)]));
      write(heading, element('H2'));
      write(wrapped(text, SIZES.text), element('P'));
      if (note !== undefined) write(wrapped(note, SIZES.note), element('P'));
      gap(4);
    } else {
      const isTitle = block.kind === 'title';
      gap(isTitle ? 0 : 2);
      write(wrapped(block.text, SIZES[block.kind]), element(isTitle ? 'H1' : 'P'));
    }
  };
  blocks.forEach(putBlock);

  pages.forEach((own, index) => {
    page = own;
    footLines.forEach((line, at) => put(line, MARGIN, footTop - at * heightOf(SIZES.note)));
    const text = drawable(font, pageOf(index + 1, pages.length));
    const x = PAGE.width - MARGIN - widthOf(font, text, SIZES.note);
    put({ text, size: SIZES.note }, x, footTop);
  });
  return { pages, elements };
}
