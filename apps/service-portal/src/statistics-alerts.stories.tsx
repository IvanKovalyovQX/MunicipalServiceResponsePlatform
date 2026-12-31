import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { main, Portal, type Globals } from './portal-story-kit.tsx';
import {
  five,
  long,
  longBreakdown,
  rounded,
  seven,
  sevenLater,
} from './statistics/alert-story-data.ts';
import {
  alertPart,
  expectInOrder,
  itemsOf,
  LOOK,
  showAll,
  unitsOf,
} from './statistics/alert-story-kit.tsx';
import { Alerts } from './statistics/alerts.tsx';
import { CITY, january, OTHER_CITY } from './statistics/story-data.ts';
import {
  asked,
  expectStops,
  field,
  helpOnPage,
  isEnglish,
  ok,
  refresh,
  table,
  textOf,
  visit,
} from './statistics/story-kit.tsx';
import { platformAdmin, texts } from './story-kit.tsx';

/** stage2-overdue-alert AC-07 AC-08 AC-NFR-01 ANL-05: units above their overdue threshold. */
const PATH = '/statistics?period=2026-01';
const meta: Meta<typeof Portal> = {
  title: 'Portal/Statistics units above the threshold',
  component: Portal,
  args: { path: PATH },
  parameters: LOOK,
  afterEach: helpOnPage,
};
export default meta;
type Story = StoryObj<typeof Portal>;

const FOCUS_AT = [
  [360, 800],
  [1024, 768],
];

/** AC-07: the place, the words, and nothing to press. */
export const Shown: Story = {
  beforeEach: visit(() => ok(january)),
  play: async ({ globals }) => {
    const part = await alertPart(globals, 2);
    await expect(itemsOf(part).map(textOf)).toEqual(
      isEnglish(globals)
        ? [
            'Lighting, North: 50.0% (1 of 2), threshold 20%',
            'Roads, South: 25.0% (1 of 4), threshold 20%',
          ]
        : [
            'Дороги, Південний: 25,0% (1 з 4), поріг 20%',
            'Освітлення, Північний: 50,0% (1 з 2), поріг 20%',
          ],
    );
    await expect(within(part).getByRole('list')).toBeVisible();
    const explanation = isEnglish(globals)
      ? 'The present state of the whole city, whatever period, district or department is chosen. A unit is a department in one district. The share is counted among the active complaints of the unit. The platform admin sets the thresholds.'
      : 'Поточний стан усього міста, незалежно від вибраного періоду, району чи служби. Підрозділ — це служба в одному районі. Частка рахується серед активних звернень підрозділу. Пороги встановлює адміністратор платформи.';
    await expect(within(part).getByText(explanation)).toBeVisible();

    const [status] = main().getAllByRole('status');
    await expect(status).toHaveTextContent(/2026/);
    const ranges = main().getByText(isEnglish(globals) ? /compared with/ : /порівняно з/);
    await expectInOrder(status, part, ranges);
    await expect(part.closest('[role="status"], [role="alert"], [aria-live]')).toBeNull();
    await expect(
      part.querySelector('a, button, [role="status"], [role="alert"], [aria-live]'),
    ).toBeNull();
    await expect(part.querySelector('h2 svg')).toHaveAttribute('aria-hidden', 'true');
  },
};

/** AC-07: the share is rounded for reading only, and the counts say why the unit is here. */
export const RoundedShare: Story = {
  beforeEach: visit(() => ok(rounded)),
  play: async ({ globals }) => {
    const items = itemsOf(await alertPart(globals, 1));
    await expect(items.map(textOf)).toEqual([
      isEnglish(globals)
        ? 'Roads, North: 20.0% (2001 of 10000), threshold 20%'
        : 'Дороги, Північний: 20,0% (2001 з 10000), поріг 20%',
    ]);
  },
};

const allUnits = (globals: Globals) =>
  isEnglish(globals)
    ? [
        ...['Roads, North', 'Lighting, North', 'Lighting, South', 'Parks, East (inactive)'],
        ...['Parks, North', 'Roads, South', 'Snow (inactive), North'],
      ]
    : [
        ...['Дороги, Північний', 'Освітлення, Південний', 'Освітлення, Північний'],
        ...['Дороги, Південний', 'Парки, Північний', 'Парки, Східний (неактивний)'],
        'Сніг (неактивна), Північний',
      ];
const noShowAll = (globals: Globals) =>
  expect(
    screen.queryByRole('button', { name: texts(globals)('statistics.alert.showAll') }),
  ).toBeNull();
/** By the keyboard, with this key. */
async function openAll(globals: Globals, key: string): Promise<HTMLElement> {
  const part = await alertPart(globals, 7);
  await expect(unitsOf(part)).toEqual(allUnits(globals).slice(0, 5));
  field(globals, 'department').focus();
  await expectStops([showAll(globals)]);
  await userEvent.keyboard(key);
  await expect(unitsOf(part)).toEqual(allUnits(globals));
  await noShowAll(globals);
  const sixth = itemsOf(part)[5];
  await expect(sixth).toHaveFocus();
  await expect(getComputedStyle(sixth ?? part).outlineStyle).toBe('solid');
  return part;
}

/** AC-08 D-05 O-3: all stay shown when the page is read again and for another period. */
export const ShowAll: Story = {
  parameters: { ...LOOK, focusAt: FOCUS_AT },
  beforeEach: visit(() => ok(asked().length > 1 ? sevenLater : seven)),
  play: async ({ globals }) => {
    const part = await openAll(globals, '{Enter}');
    await expect(itemsOf(part)[0]).toHaveTextContent(/4 (of|з) 8/);
    await userEvent.click(refresh(globals));
    await waitFor(async () =>
      expect(itemsOf(await alertPart(globals, 7))[0]).toHaveTextContent(/5 (of|з) 8/),
    );
    await expect(unitsOf(await alertPart(globals, 7))).toEqual(allUnits(globals));
    await expect(refresh(globals)).toHaveFocus();

    const months = screen.getByRole('combobox', { name: texts(globals)('statistics.kind.month') });
    await userEvent.selectOptions(months, '2025-12');
    await waitFor(() => expect(asked()).toHaveLength(3));
    await expect(unitsOf(await alertPart(globals, 7))).toEqual(allUnits(globals));
    await noShowAll(globals);
  },
};
export const ShowAllWithSpace: Story = {
  beforeEach: visit(() => ok(seven)),
  play: async ({ globals }) => {
    await openAll(globals, ' ');
  },
};

/** AC-08 O-3: another city starts with five, and so does the first one after it. */
export const ShowAllByCity: Story = {
  args: { path: `${PATH}&cityId=${CITY}` },
  beforeEach: visit((query) => ok({ ...seven, cityId: query.get('cityId') ?? '' }), platformAdmin),
  play: async ({ globals }) => {
    await alertPart(globals, 7);
    await userEvent.click(showAll(globals));
    await expect(itemsOf(await alertPart(globals, 7))).toHaveLength(7);
    const city = screen.getByRole('combobox', { name: texts(globals)('statistics.city') });
    for (const [index, id] of [OTHER_CITY, CITY].entries()) {
      await userEvent.selectOptions(city, id);
      await waitFor(() => expect(asked().length).toBeGreaterThan(index + 1));
      await expect(itemsOf(await alertPart(globals, 7))).toHaveLength(5);
      await expect(showAll(globals)).toBeVisible();
    }
  },
};

export const FiveAlerts: Story = {
  beforeEach: visit(() => ok(five)),
  play: async ({ globals }) => {
    await expect(itemsOf(await alertPart(globals, 5))).toHaveLength(5);
    await noShowAll(globals);
  },
};

/** AC-NFR-01: names of 80 characters, and marks of inactive parts. */
export const LongNames: Story = {
  parameters: { ...LOOK, focusAt: FOCUS_AT },
  beforeEach: visit(() => ok(long)),
  play: async ({ globals }) => {
    await table(globals);
    await expect(itemsOf(await alertPart(globals, 7))).toHaveLength(5);
  },
};
/** The part alone starts open, so that every check of the window sees all seven. */
export const LongNamesExpanded: Story = {
  parameters: { noHelp: true },
  render: () => <Alerts isOpen breakdown={longBreakdown} onShowAll={() => undefined} />,
  play: async ({ globals }) => {
    const part = await alertPart(globals, 7);
    await expect(itemsOf(part)).toHaveLength(7);
    await noShowAll(globals);
    // Nothing takes the focus without a press.
    await expect(document.body).toHaveFocus();
  },
};
