import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReportInput } from '../report.ts';
import { documentOf } from './document.ts';
import { readPdf, type Node, type Pdf } from './pdf-reader.ts';
import { toPdf } from './write.ts';

/** Makes files as the portal does and reads them back, for unit tests only. */
export const fontFile = new Uint8Array(
  readFileSync(new URL('font/Roboto-Regular-cut.ttf', import.meta.url)),
);
export function pdfOf(input: ReportInput, name?: string): Pdf & { size: number } {
  const bytes = toPdf(documentOf(input), fontFile);
  // To look at with other programs: `PDF_OUT=/some/folder pnpm test:unit`.
  const folder = process.env.PDF_OUT;
  if (folder && name) {
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, `${name}.pdf`), bytes);
  }
  return { ...readPdf(bytes), size: bytes.length };
}

const cellOf = ({ texts }: Node) => texts.join(' / ');
/** What is read out, in order: each text as a line, and each row of a table with `|`. */
export const linesOf = ({ tree }: Pdf): string[] =>
  tree.kids.flatMap(({ type, texts, kids }) =>
    type === 'Table' ? kids.map((row) => row.kids.map(cellOf).join('|')) : [texts.join('')],
  );
export const tablesOf = ({ tree }: Pdf): Node[] => tree.kids.filter(({ type }) => type === 'Table');
/** The first cells of the last table without its names of columns. */
export const namesIn = (pdf: Pdf): string[] =>
  (tablesOf(pdf).at(-1)?.kids ?? []).slice(1).map((row) => cellOf(row.kids[0] ?? row));
