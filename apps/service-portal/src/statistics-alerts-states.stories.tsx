import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, within } from 'storybook/test';
import { heading, main, Portal } from './portal-story-kit.tsx';
import {
  alertPart,
  expectInOrder,
  expectNoAlert,
  itemsOf,
  LOOK,
} from './statistics/alert-story-kit.tsx';
import { january, NORTH, preparing, special } from './statistics/story-data.ts';
import {
  asked,
  down,
  field,
  helpOnPage,
  isEnglish,
  never,
  ok,
  partTable,
  PATIENCE,
  refresh,
  rowsOf,
  table,
  textOf,
  visit,
} from './statistics/story-kit.tsx';
import { texts } from './story-kit.tsx';

/** stage2-overdue-alert AC-09 ANL-05: what the page says when no unit is above, or none is known. */
const PATH = '/statistics?period=2026-01';
const meta: Meta<typeof Portal> = {
  title: 'Portal/Statistics units above the threshold states',
  component: Portal,
  args: { path: PATH },
  parameters: LOOK,
  afterEach: helpOnPage,
};
export default meta;
type Story = StoryObj<typeof Portal>;

export const NoneAbove: Story = {
  beforeEach: visit(() => ok(special)),
  play: async ({ globals }) => {
    await partTable(globals, 'statistics.byDistrict');
    await expectNoAlert(globals);
  },
};

export const Preparing: Story = {
  beforeEach: visit(() => ok(preparing)),
  play: async ({ globals }) => {
    await heading(texts(globals)('statistics.title'));
    const text = texts(globals)('statistics.preparing');
    await expect(await main().findByText(text, undefined, PATIENCE)).toBeVisible();
    await expectNoAlert(globals);
  },
};

/** AC-09 A-5: unknown is never shown as normal. */
export const Unknown: Story = {
  beforeEach: visit(() => ok({ ...january, breakdown: null })),
  play: async ({ globals }) => {
    const figures = await table(globals);
    const unknown = main().getByText(
      isEnglish(globals)
        ? 'Overdue thresholds are temporarily unavailable. It is not known whether any unit is above its threshold.'
        : 'Пороги прострочення тимчасово недоступні. Невідомо, чи перевищив свій поріг якийсь підрозділ.',
    );
    await expect(unknown).toBeVisible();
    // The only alert is the one about districts and departments, with "Try again".
    const alert = main().getByRole('alert');
    await expect(alert).toHaveTextContent(texts(globals)('statistics.partsUnavailable'));
    const retry = { name: texts(globals)('state.retry') };
    await expect(within(alert).getByRole('button', retry)).toBeVisible();
    await expectInOrder(main().getAllByRole('status')[0], unknown, figures, alert);
    await expect(screen.queryByText(texts(globals)('statistics.alert.explanation'))).toBeNull();
    const headings = screen.getAllByRole('heading', { level: 2 }).map(textOf);
    await expect(headings).toEqual([texts(globals)('statistics.name.overdue')]);
  },
};

type Warning = 'statistics.late' | 'statistics.incomplete' | 'statistics.unknownTime';
const warned = (state: Partial<typeof january>, warnings: readonly Warning[]): Story => ({
  beforeEach: visit(() => ok({ ...january, ...state })),
  play: async ({ globals }) => {
    const part = await alertPart(globals, 2);
    await expect(itemsOf(part)).toHaveLength(2);
    const shown = warnings.map((warning) => main().getByText(texts(globals)(warning)));
    await expectInOrder(...shown, part);
  },
});
export const LateAndIncomplete = warned({ isLate: true, history: 'INCOMPLETE' }, [
  ...(['statistics.late', 'statistics.incomplete'] as const),
]);
export const UnknownTime = warned({ upToDateAt: null, isLate: true }, ['statistics.unknownTime']);

/** AC-09 O-4: without an answer there is only the general error. */
export const UnavailableWithFilter: Story = {
  args: { path: `${PATH}&districtId=${NORTH}` },
  beforeEach: visit(down),
  play: async ({ globals }) => {
    await heading(texts(globals)('statistics.title'));
    const alert = await main().findByRole('alert', undefined, PATIENCE);
    await expect(alert).toHaveTextContent(texts(globals)('problem.temporary'));
    await expectNoAlert(globals);
  },
};

export const RefreshFails: Story = {
  beforeEach: visit(() => (asked().length > 1 ? down() : ok(january))),
  play: async ({ globals }) => {
    const before = itemsOf(await alertPart(globals, 2)).map(textOf);
    const figures = rowsOf(await table(globals));
    await userEvent.click(refresh(globals));
    const alert = await main().findByRole('alert', undefined, PATIENCE);
    await expect(alert).toHaveTextContent(texts(globals)('problem.temporary'));
    await expect(itemsOf(await alertPart(globals, 2)).map(textOf)).toEqual(before);
    await expect(rowsOf(await table(globals))).toEqual(figures);
  },
};

/** AC-09: nothing of the earlier answer stands under the new choice. */
let answer: (response: Response) => void = () => undefined;
export const Loading: Story = {
  beforeEach: visit((query) => {
    if (!query.has('districtId')) return ok(january);
    return query.get('districtId') === NORTH
      ? new Promise<Response>((resolve) => (answer = resolve))
      : never();
  }),
  play: async ({ globals }) => {
    await alertPart(globals, 2);
    await userEvent.selectOptions(field(globals, 'district'), NORTH);
    await expect(main().getByText(texts(globals)('common.loading'))).toBeVisible();
    await expectNoAlert(globals);
    answer(Response.json(january));
    await expect(itemsOf(await alertPart(globals, 2))).toHaveLength(2);
  },
};
