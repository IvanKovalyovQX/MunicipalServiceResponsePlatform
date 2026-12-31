import { expect, screen, within } from 'storybook/test';
import { main, type Globals } from '../portal-story-kit.tsx';
import { texts } from '../story-kit.tsx';
import { isEnglish, PATIENCE, textOf } from './story-kit.tsx';

/** Helpers of the stories about units above their overdue threshold. */
export const LOOK = { forced: true, windows: [[320, 800]], axeAt: [320] };
const HEADING = /^(Units above their overdue threshold|Підрозділи, що перевищили поріг)/;
export const alertHeading = () => screen.queryByRole('heading', { name: HEADING });

/** The part with this number of units in its heading. */
export async function alertPart(globals: Globals, count: number): Promise<HTMLElement> {
  const name = isEnglish(globals)
    ? `Units above their overdue threshold: ${count}`
    : `Підрозділи, що перевищили поріг прострочення: ${count}`;
  const heading = await screen.findByRole('heading', { level: 2, name }, PATIENCE);
  const part = heading.closest('section');
  if (!part) throw new Error('The heading is not in a part');
  return part;
}
export const itemsOf = (part: HTMLElement) => within(part).getAllByRole('listitem');
/** Department and district of each item, in the order shown. */
export const unitsOf = (part: HTMLElement) =>
  itemsOf(part).map((item) => textOf(item).replace(/: \d.*$/, ''));
export const showAll = (globals: Globals) =>
  screen.getByRole('button', { name: texts(globals)('statistics.alert.showAll') });

/** Each stands after the one before it on the page. */
export async function expectInOrder(...elements: (Element | null | undefined)[]): Promise<void> {
  for (const [index, element] of elements.entries()) {
    await expect(element).toBeInstanceOf(Element);
    const before = elements[index - 1];
    if (!before || !element) continue;
    const place = before.compareDocumentPosition(element);
    await expect(place & Node.DOCUMENT_POSITION_FOLLOWING, `element ${index}`).toBeTruthy();
  }
}
/** Neither the part nor any of its texts. */
export async function expectNoAlert(globals: Globals): Promise<void> {
  const t = texts(globals);
  await expect(alertHeading()).toBeNull();
  await expect(main().queryByText(t('statistics.alert.explanation'))).toBeNull();
  await expect(main().queryByText(t('statistics.alert.unknown'))).toBeNull();
}
