import type { Locale } from '@msrp/contracts';
import { ApiError } from '@msrp/ui/http';
import type { Round } from '../../../packages/ui/.storybook/look-checks.ts';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { SIZES, texts } from './story-kit.tsx';

type Globals = Record<string, unknown>;
const page = window as unknown as { storyRequests: number };
export const localeOf = ({ locale }: Globals): Locale => (locale === 'en' ? 'en' : 'uk');

/** Counts what the page asks, for the runner and for "nothing was sent". */
export function counted<T extends object>(api: T): T {
  page.storyRequests = 0;
  return new Proxy(api, {
    get(target, key) {
      const value: unknown = Reflect.get(target, key);
      if (typeof value !== 'function') return value;
      return (...args: unknown[]): unknown => {
        page.storyRequests += 1;
        return Reflect.apply(value, target, args);
      };
    },
  });
}

/** Answers that wait until they are released. The first of them fails. */
export function heldAnswers() {
  let waiting: (() => void) | undefined;
  let hasFailed = false;
  return {
    release: () => waiting?.(),
    answer: <T,>(right: () => Promise<T>) =>
      new Promise<T>((resolve, reject) => {
        waiting = () => {
          waiting = undefined;
          if (hasFailed) resolve(right());
          else reject(new ApiError(502, 'UPSTREAM_UNAVAILABLE'));
          hasFailed = true;
        };
      }),
  };
}

/** For the runner. The buttons of an entry have an order. */
export const buttonAt = (id: string, place: number) =>
  `[data-actions="${id}"] button:nth-of-type(${place})`;
export const ADD = 'main div:has(+ [data-list]) > button';
export const HEADING = 'main h1';
/** A button of a window, in the language in which the runner looks. */
const uk = texts({ locale: 'uk' });
export const pressed = (key: 'common.cancel' | 'admin.save' | 'admin.disable' | 'admin.delete') =>
  `button:text-is("${uk(key)}")`;
const COMPUTER = [1280, 800] as const;
const PHONE = [360, 640] as const;
export const toPhone = { at: COMPUTER, to: [PHONE] } as const;
export const toComputer = { at: PHONE, to: [COMPUTER] } as const;
/** What every page has: "Edit" of an entry and "Add", with a name half typed or not. */
export const windowRounds = (id: string): readonly Round[] => {
  const edit = buttonAt(id, 1);
  return [
    { ...toPhone, open: edit, type: '1024', leave: pressed('common.cancel'), then: edit },
    { ...toComputer, open: edit, type: '1024', leave: 'Escape', then: edit },
    { ...toComputer, open: ADD, type: '1024', leave: pressed('common.cancel'), then: ADD },
    { at: COMPUTER, to: [PHONE, COMPUTER, PHONE], open: edit, leave: 'Escape', then: edit },
    { ...toPhone, open: ADD, type: '1024', leave: 'Escape', then: ADD },
  ];
};
/** A refusal is shown while the width changes, from both sides. The server refuses twice. */
export const refusedRounds = (open: string, refused: string): readonly Round[] =>
  [toPhone, toComputer].map((side) => ({
    ...{ ...side, open, refused, leave: pressed('common.cancel'), then: open },
  }));
/** An answer that is awaited while the width changes twice. The first one fails. */
export const pendingRounds = (id: string): readonly Round[] => {
  const enable = buttonAt(id, 2);
  const awaited = {
    ...{ at: COMPUTER, open: enable, pending: enable, leave: '[data-helper]' },
    to: [
      [1023, 768],
      [1024, 768],
      [1023, 768],
    ],
  } as const;
  return [
    { ...awaited, then: enable },
    // From a phone.
    {
      ...{ ...awaited, at: PHONE, then: HEADING },
      to: [
        [1024, 768],
        [1023, 768],
      ],
    },
  ];
};

export const AT_1024 = (id: string) => ({
  ...{ windowSize: { width: 1024, height: 768 }, axeAt: [1024], still: true, header: true },
  forced: true,
  across: [
    {
      ...{ focus: buttonAt(id, 2), from: [1280, 800], to: [1023, 768], then: buttonAt(id, 2) },
      on: [{ to: [1024, 768], then: buttonAt(id, 2) }],
    },
    { focus: ADD, from: [1280, 800], to: [1023, 768], then: ADD },
  ],
});
export const AT_360 = {
  ...{ windowSize: { width: 360, height: 640 }, header: true, forced: true },
} as const;
export const EXTREMES = {
  ...{ windowSize: { width: 1024, height: 768 }, header: true, forced: true, axeAt: [1024] },
  ...{ focusAt: [[1024, 768]], windows: [...SIZES, [1920, 1080]] },
} as const;

/** An entry as the admin should see it. */
export interface Shown {
  readonly name: string;
  /** By the label of the fact. */
  readonly facts: Readonly<Record<string, string>>;
  readonly enabled?: boolean;
  readonly buttons: readonly string[];
}
interface Listed {
  readonly label: string;
  readonly headers: readonly string[];
  readonly entries: readonly Shown[];
}
const main = () => within(screen.getByRole('main'));
const allEntries = () => [...document.querySelectorAll<HTMLElement>('main [data-entry]')];

async function expectEntry(entry: HTMLElement, shown: Shown, globals: Globals) {
  const t = texts(globals);
  const buttons = within(entry).getAllByRole('button');
  await expect(buttons.map(({ textContent }) => textContent)).toEqual(shown.buttons);
  for (const button of buttons) {
    await expect(button).toHaveAccessibleName(`${button.textContent}: ${shown.name}`);
    await expect(button).toBeVisible();
  }
  await expect(within(entry).queryByRole('link')).toBeNull();
  const badges = [...entry.querySelectorAll<HTMLElement>('[class*="_badge_"]')];
  await expect(badges).toHaveLength(shown.enabled === undefined ? 0 : 1);
  for (const badge of badges) {
    await expect(badge.textContent).toBe(t(shown.enabled ? 'admin.enabled' : 'admin.disabled'));
    const icon = badge.querySelector('svg');
    await expect(icon).toHaveAttribute('data-icon', shown.enabled ? 'check' : 'cross');
    await expect(icon).toHaveAttribute('aria-hidden', 'true');
    await expect(getComputedStyle(badge).color).toBe(
      shown.enabled ? 'rgb(27, 98, 56)' : 'rgb(82, 102, 110)',
    );
  }
}

/** AC-01 AC-02 AC-NFR-01: one table, every fact in its column, and a row that does nothing. */
export async function expectTable({ label, headers, entries }: Listed, globals: Globals) {
  const table = await screen.findByRole('table', { name: label });
  await expect(screen.getAllByRole('table')).toHaveLength(1);
  const columns = within(table).getAllByRole('columnheader');
  await expect(columns.map(({ textContent }) => textContent)).toEqual(headers);
  const names = within(table).getAllByRole('rowheader');
  await expect(names.map(({ textContent }) => textContent)).toEqual(entries.map((it) => it.name));
  await expect(allEntries()).toHaveLength(entries.length);
  for (const [index, entry] of allEntries().entries()) {
    const shown = entries[index]!;
    const cells = within(entry).getAllByRole('cell').slice(0, -1);
    const facts = headers.slice(1, -1).map((header) => shown.facts[header]);
    await expect(cells.map(({ textContent }) => textContent)).toEqual(facts);
    await expectEntry(entry, shown, globals);
    await expect(entry).not.toHaveAttribute('tabindex');
    const sent = page.storyRequests;
    await userEvent.click(names[index]!);
    await expect(document.querySelector('dialog')).toBeNull();
    await expect(page.storyRequests).toBe(sent);
  }
  document.querySelector<HTMLElement>(ADD)!.focus();
  for (const { name, buttons } of entries) {
    for (const button of buttons) {
      await userEvent.tab();
      await expect(document.activeElement).toHaveAccessibleName(`${button}: ${name}`);
    }
  }
}

/** AC-03 AC-NFR-01: a list of cards, each with its name as a heading and a label for every fact. */
export async function expectCards({ label, entries }: Listed, globals: Globals) {
  const list = await screen.findByRole('list', { name: label });
  await expect(screen.queryByRole('table')).toBeNull();
  await expect(screen.queryByRole('columnheader')).toBeNull();
  await expect(allEntries().map(({ parentElement }) => parentElement)).toEqual(
    entries.map(() => list),
  );
  for (const [index, entry] of allEntries().entries()) {
    const shown = entries[index]!;
    await expect(within(entry).getByRole('heading', { level: 2 }).textContent).toBe(shown.name);
    const facts = within(entry)
      .getAllByRole('term')
      .map((term) => [term.textContent, term.parentElement!.querySelector('dd')!.textContent]);
    await expect(Object.fromEntries(facts)).toEqual(shown.facts);
    await expectEntry(entry, shown, globals);
    // One edge, that of the card.
    for (const part of entry.querySelectorAll('div'))
      await expect(getComputedStyle(part).borderTopWidth).toBe('0px');
  }
  await expectWholeWords();
}
/** AC-05: every button of the cards but "Enable" opens its window, and "Cancel" gives it back. */
export async function expectWindows(globals: Globals) {
  const t = texts(globals);
  for (const button of document.querySelectorAll<HTMLElement>('main [data-actions] button')) {
    if (button.textContent === t('admin.enable')) continue;
    await userEvent.click(button);
    const open = await waitFor(() => {
      const found = document.querySelector<HTMLElement>('dialog:modal');
      if (!found) throw new Error('no window');
      return found;
    });
    await userEvent.click(within(open).getByRole('button', { name: t('common.cancel') }));
    await waitFor(() => expect(document.querySelector('dialog')).toBeNull());
    await expect(button).toHaveFocus();
  }
}
/** AC-NFR-02: a button may stand on a line of its own, but its text is on one line. */
export async function expectWholeWords() {
  for (const button of main().getAllByRole('button')) {
    const range = document.createRange();
    range.selectNodeContents(button);
    const lines = new Set([...range.getClientRects()].map(({ top }) => Math.round(top)));
    await expect(lines.size, button.textContent).toBe(1);
  }
}
export const expectWidth = () =>
  expect(screen.getByRole('main').getBoundingClientRect().width).toBeLessThanOrEqual(960);
