import type { StaffComplaint } from '@msrp/contracts';
import { photo, UNBROKEN, video } from '@msrp/ui/complaints/story-data';
import { expect, within } from 'storybook/test';
import { mine, page, staffFile, text as t, waiting } from './story-kit.tsx';

/** Data and helpers for the stories about the look of a complaint. For stories only. */
export const PHONE = { windowSize: { width: 360, height: 640 } } as const;
export const COMPUTER = { windowSize: { width: 1280, height: 800 } } as const;
export type Size = typeof PHONE | typeof COMPUTER;

const boxOf = (element: Element) => element.getBoundingClientRect();
/** One under another, on the screen and for whoever reads the page in its order. */
export async function expectInOrder(...parts: readonly Element[]) {
  for (const [index, part] of parts.entries()) {
    const next = parts[index + 1];
    if (!next) return;
    const follows = part.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING;
    await expect(follows, `${next.textContent} after ${part.textContent}`).toBeTruthy();
    await expect(boxOf(next).top).toBeGreaterThanOrEqual(boxOf(part).bottom - 1);
  }
}

const blocks = () =>
  [...document.querySelectorAll('main section')].filter(
    (part) => getComputedStyle(part).borderTopWidth !== '0px',
  );
/** One column of the agreed width: blocks with an edge, space between them, none empty. */
export async function expectColumn() {
  const parts = blocks();
  await expect(parts.length).toBeGreaterThanOrEqual(3);
  for (const [index, part] of parts.entries()) {
    await expect(part).not.toBeEmptyDOMElement();
    await expect(boxOf(part).width).toBe(Math.min(640, innerWidth - 32));
    const last = parts[index - 1];
    if (last) await expect(boxOf(part).top - boxOf(last).bottom).toBeGreaterThanOrEqual(16);
  }
}
/** High enough to press, and on a phone as wide as what holds them. */
export async function expectButtons() {
  const back = page().getByRole('link', { name: t('queue.card.back') });
  await expect(boxOf(back).height).toBeGreaterThanOrEqual(44);
  for (const button of page().getAllByRole('button')) {
    const { width, height } = boxOf(button);
    await expect(height).toBeGreaterThanOrEqual(44);
    const place = boxOf(button.parentElement!).width;
    if (innerWidth < 768) await expect(Math.round(width)).toBe(Math.round(place));
    else await expect(width).toBeLessThan(place / 2);
  }
}

export const heading = (name: string) => page().getByRole('heading', { name });
/** The block that a heading belongs to. */
export const partOf = (name: string) => heading(name).closest('section')!;
export const state = () => document.querySelector('[data-state]')!.closest('section')!;
export const history = () => partOf(t('queue.label.history'));
export const map = () => page().getByRole('img', { name: t('district.map') });
export const actions = () => [...document.querySelectorAll('main [data-action]')];
export const fact = (label: string) =>
  within(state()).getByText(label, { selector: 'dt' }).nextElementSibling;

const wide = { uk: 'W'.repeat(100), en: 'W'.repeat(100) };
const many = Array.from({ length: 20 }, (_, index) => staffFile(`photo-${index}`));
const videos = Array.from({ length: 5 }, (_, index) => staffFile(`film-${index}`, {}, video));
const LONG_NAMES: Partial<StaffComplaint> = {
  category: { id: 'wide', name: wide },
  object: { ...waiting.object, title: wide },
  unit: { id: 'wide', name: wide, active: true },
  assignee: { isMe: false, name: 'W'.repeat(100) },
  description: UNBROKEN,
  log: Array.from({ length: 30 }, () => ({
    ...mine.log[1]!,
    ...{ name: 'W'.repeat(100), comment: UNBROKEN.slice(0, 1000) },
  })),
};
export const long: StaffComplaint = { ...mine, ...LONG_NAMES };
export const longResolved: StaffComplaint = {
  ...{ ...long, status: 'CLOSED', closedAt: '2026-12-22T10:00:00Z', actions: [] },
  ...{ closingComment: UNBROKEN.slice(0, 1000), files: [...many, ...videos] },
  evidence: [staffFile('proof', {}, photo('#a7b77a'))],
};
/** Every size of the criterion that the runner does not take by itself. */
export const SIZES = {
  windows: [
    ...[360, 767, 768, 1023, 1024, 1280].map((width) => [width, 800] as const),
    ...([640, 1280, 360] as const).map((width) => [width, 400] as const),
  ],
  focusAt: [
    [1280, 400],
    [360, 400],
  ],
} as const;
