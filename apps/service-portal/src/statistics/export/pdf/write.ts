import type { ReportDocument } from './document.ts';
import { layoutOf, PAGE, RULE, type Page } from './layout.ts';
import { hexOf, number, objects, ref, textOf, unitsOf, type Objects } from './objects.ts';
import { addTags } from './tags.ts';
import { glyphsOf, joined } from './text.ts';
import { readFont, type Font } from './ttf.ts';

const NAME = '/Roboto-Regular';
const encoder = new TextEncoder();

const linesIn = <T>(items: readonly T[], size: number) =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );

/** Which letter each glyph shows, so that a text can be found and copied. */
function lettersOf(used: ReadonlyMap<number, string>): string {
  // One list holds at most 100 letters.
  const lists = linesIn([...used], 100).map((list) =>
    [
      `${list.length} beginbfchar`,
      ...list.map(([glyph, letter]) => `${hexOf([glyph])} ${hexOf(unitsOf(letter))}`),
      'endbfchar',
    ].join('\n'),
  );
  return [
    '/CIDInit /ProcSet findresource begin',
    '12 dict begin',
    'begincmap',
    '/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def',
    '/CMapName /Adobe-Identity-UCS def',
    '/CMapType 2 def',
    '1 begincodespacerange',
    '<0000> <FFFF>',
    'endcodespacerange',
    ...lists,
    'endcmap',
    'CMapName currentdict /CMap defineresource pop',
    'end',
    'end',
  ].join('\n');
}

function addFont(file: Objects, font: Font, used: ReadonlyMap<number, string>): number {
  const { ascent, descent, capHeight, box, bytes } = font;
  const content = file.add({ entries: `/Length1 ${bytes.length}`, bytes });
  const measures = [
    `/FontBBox [ ${box.map(number).join(' ')} ] /ItalicAngle 0 /StemV 80`,
    `/Ascent ${number(ascent)} /Descent ${number(descent)} /CapHeight ${number(capHeight)}`,
  ].join(' ');
  const descriptor = file.add(
    `<< /Type /FontDescriptor /FontName ${NAME} /Flags 32 ${measures} /FontFile2 ${ref(content)} >>`,
  );
  const widths = [...used.keys()].map((glyph) => `${glyph} [ ${number(font.widthOf(glyph))} ]`);
  const system = '/CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >>';
  const glyphs = file.add(
    `<< /Type /Font /Subtype /CIDFontType2 /BaseFont ${NAME} ${system} /FontDescriptor ${ref(descriptor)} /CIDToGIDMap /Identity /W [ ${widths.join(' ')} ] >>`,
  );
  const letters = file.add({ entries: '', bytes: encoder.encode(lettersOf(used)) });
  return file.add(
    `<< /Type /Font /Subtype /Type0 /BaseFont ${NAME} /Encoding /Identity-H /DescendantFonts [ ${ref(glyphs)} ] /ToUnicode ${ref(letters)} >>`,
  );
}

/** What is drawn on a page. Each text belongs to the tree, or says that it is not read out. */
function drawingOf({ pieces, rules }: Page, font: Font, used: Map<number, string>): string {
  let mark = 0;
  const texts = pieces.map(({ text, x, y, size, element }) => {
    const glyphs = glyphsOf(font, text);
    for (const { glyph, letter } of glyphs) used.set(glyph, letter);
    const opening = element ? `/${element.type} << /MCID ${mark} >> BDC` : '/Artifact BMC';
    if (element) mark += 1;
    const codes = hexOf(glyphs.map(({ glyph }) => glyph));
    return `${opening}\nBT /F ${number(size)} Tf ${number(x)} ${number(y)} Td ${codes} Tj ET\nEMC`;
  });
  const { from, to } = RULE;
  const lines = rules.map((y) => `${number(from)} ${number(y)} m ${number(to)} ${number(y)} l S`);
  return [...texts, '/Artifact BMC', '0.6 G 0.5 w', ...lines, 'EMC'].join('\n');
}

/** The report as a PDF file. The same document and font give the same bytes. */
export function toPdf(document: ReportDocument, fontBytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const font = readFont(fontBytes);
  const { pages, elements } = layoutOf(document, font);
  const file = objects();
  const used = new Map<number, string>();
  const [tree, own] = [file.reserve(), pages.map((page) => ({ page, id: file.reserve() }))];
  const drawings = pages.map((page) => drawingOf(page, font, used));
  const fontId = addFont(file, font, used);
  own.forEach(({ id }, index) => {
    const content = file.add({ entries: '', bytes: encoder.encode(drawings[index]) });
    const size = `/MediaBox [ 0 0 ${PAGE.width} ${PAGE.height} ]`;
    const resources = `/Resources << /Font << /F ${ref(fontId)} >> >>`;
    file.set(
      id,
      `<< /Type /Page /Parent ${ref(tree)} ${size} ${resources} /Contents ${ref(content)} /StructParents ${index} /Tabs /S >>`,
    );
  });
  const kids = own.map(({ id }) => ref(id)).join(' ');
  file.set(tree, `<< /Type /Pages /Kids [ ${kids} ] /Count ${pages.length} >>`);
  const tags = addTags(file, elements, own);
  const reading = `/MarkInfo << /Marked true >> /StructTreeRoot ${ref(tags)} /Lang (${document.locale})`;
  const root = file.add(
    `<< /Type /Catalog /Pages ${ref(tree)} ${reading} /ViewerPreferences << /DisplayDocTitle true >> >>`,
  );
  // Nothing about the person, the time or the program (ANL-07).
  const info = file.add(`<< /Title ${textOf(joined(document.title))} >>`);
  return file.fileOf(root, info);
}
