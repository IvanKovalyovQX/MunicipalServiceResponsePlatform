import type { Element, Page, Piece } from './layout.ts';
import { ref, type Objects } from './objects.ts';

type ReadPiece = Piece & { readonly element: Element };
/** What is read out from a page. The place in this list is the number of the text on the page. */
export const readPieces = ({ pieces }: Page): ReadPiece[] =>
  pieces.filter((piece): piece is ReadPiece => piece.element !== undefined);

/** The tree that a screen reader follows, and the way back to it from each page. */
export function addTags(
  file: Objects,
  elements: readonly Element[],
  pages: readonly { readonly page: Page; readonly id: number }[],
): number {
  const [root, document] = [file.reserve(), file.reserve()];
  const ids = new Map<Element, number>();
  const idOf = (element: Element) => {
    const id = ids.get(element) ?? file.reserve();
    ids.set(element, id);
    return id;
  };
  const texts = new Map<Element, string[]>();
  const ways = pages.map(({ page, id }, index) => {
    const pieces = readPieces(page);
    pieces.forEach(({ element }, mark) => {
      const own = texts.get(element) ?? [];
      own.push(`<< /Type /MCR /Pg ${ref(id)} /MCID ${mark} >>`);
      texts.set(element, own);
    });
    return `${index} [ ${pieces.map(({ element }) => ref(idOf(element))).join(' ')} ]`;
  });
  const write = (element: Element, parent: number) => {
    const { type, scope, parts } = element;
    const id = idOf(element);
    const kids = [...(texts.get(element) ?? []), ...parts.map((part) => ref(idOf(part)))];
    const attributes = scope ? ` /A << /O /Table /Scope /${scope} >>` : '';
    const entries = `/S /${type} /P ${ref(parent)}${attributes} /K [ ${kids.join(' ')} ]`;
    file.set(id, `<< /Type /StructElem ${entries} >>`);
    for (const part of parts) write(part, id);
  };
  for (const element of elements) write(element, document);
  const kids = elements.map((element) => ref(idOf(element))).join(' ');
  file.set(document, `<< /Type /StructElem /S /Document /P ${ref(root)} /K [ ${kids} ] >>`);
  const parents = file.add(`<< /Nums [ ${ways.join(' ')} ] >>`);
  file.set(
    root,
    `<< /Type /StructTreeRoot /K ${ref(document)} /ParentTree ${ref(parents)} /ParentTreeNextKey ${pages.length} >>`,
  );
  return root;
}
