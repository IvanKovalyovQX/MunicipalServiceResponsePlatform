import type { AnalyticsSummary } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor } from 'storybook/test';
import { answers, heading, main, Portal, type Globals } from './portal-story-kit.tsx';
import { bothButtons, button, noButtons } from './statistics/export-story-kit.tsx';
import { ActionRow } from './statistics/export/report-actions.tsx';
import {
  CITIES,
  CITY,
  january,
  NORTH,
  preparing,
  withoutComplaints,
} from './statistics/story-data.ts';
import {
  byPart,
  down,
  expectStops,
  field,
  never,
  ok,
  PATIENCE,
  refresh,
  table,
  textOf,
  visit,
} from './statistics/story-kit.tsx';
import { executor, platformAdmin, texts } from './story-kit.tsx';

/** stage2-report-export AC-09 AC-NFR-01: when the statistics can be saved as a file. */
const PATH = '/statistics?period=2026-01';
const meta: Meta<typeof Portal> = {
  title: 'Portal/Statistics export states',
  component: Portal,
  args: { path: PATH },
  parameters: { forced: true, windows: [[320, 800]], axeAt: [320] },
};
export default meta;
type Story = StoryObj<typeof Portal>;

/** AC-09: the name of the city is awaited, because the file begins with it. */
let release: () => void = () => undefined;
export const CityListLoading: Story = {
  args: { path: `${PATH}&cityId=${CITY}` },
  beforeEach: () => {
    const restore = visit(byPart, platformAdmin)();
    answers.set(
      '/cities',
      () =>
        new Promise((resolve) => {
          release = () => resolve(Response.json({ items: CITIES, nextCursor: null }));
        }),
    );
    return restore;
  },
  play: async ({ globals }) => {
    await table(globals);
    await expect(refresh(globals)).toBeVisible();
    await noButtons(globals);
    release();
    await bothButtons(globals);
  },
};

export const FilterLoading: Story = {
  beforeEach: visit((query) => (query.has('districtId') ? never() : ok(january))),
  play: async ({ globals }) => {
    await bothButtons(globals);
    await userEvent.selectOptions(field(globals, 'district'), NORTH);
    await expect(main().getByText(texts(globals)('common.loading'))).toBeVisible();
    await noButtons(globals);
  },
};

export const Preparing: Story = {
  beforeEach: visit(() => ok(preparing)),
  play: async ({ globals }) => {
    await heading(texts(globals)('statistics.title'));
    await main().findByText(texts(globals)('statistics.preparing'));
    await expect(refresh(globals)).toBeVisible();
    await noButtons(globals);
  },
};

export const ErrorWithoutFigures: Story = {
  beforeEach: visit(down),
  play: async ({ globals }) => {
    await heading(texts(globals)('statistics.title'));
    await main().findByRole('alert', undefined, PATIENCE);
    await noButtons(globals);
  },
};

export const WithoutCity: Story = {
  args: { path: '/statistics' },
  beforeEach: visit(byPart, platformAdmin),
  play: async ({ globals }) => {
    await heading(texts(globals)('statistics.title'));
    await main().findByText(texts(globals)('statistics.chooseCity'));
    await noButtons(globals);
  },
};

/** AC-09 ROLE-02 */
export const Executor: Story = {
  beforeEach: visit(byPart, executor),
  play: async ({ globals }) => {
    await screen.findByRole('heading', { name: texts(globals)('portal.noAccess.title') });
    await noButtons(globals);
  },
};

const expectRow = async (globals: Globals) => {
  const names = main().getAllByRole('button').slice(-3).map(textOf);
  await expect(names).toEqual(
    globals.locale === 'en'
      ? ['Refresh', 'Download CSV', 'Download XLSX']
      : ['Оновити', 'Завантажити CSV', 'Завантажити XLSX'],
  );
};
/** AC-09 E-6: what the page shows can be saved, whatever is said about it. */
const savable = (summary: AnalyticsSummary): Story => ({
  beforeEach: visit(() => ok(summary)),
  play: async ({ globals }) => {
    await bothButtons(globals);
    await expectRow(globals);
  },
});
export const LateIncompleteUnknown = savable({
  ...january,
  ...{ upToDateAt: null, isLate: true, history: 'INCOMPLETE' },
});
export const WithoutBreakdown = savable({ ...january, breakdown: null });
export const AllZeros = savable(withoutComplaints);

/** AC-NFR-01: the order of the row for the Tab key, and names that are the visible texts. */
export const Buttons: Story = {
  parameters: {
    focusAt: [
      [360, 800],
      [1024, 768],
    ],
  },
  beforeEach: visit(byPart),
  play: async ({ globals }) => {
    await bothButtons(globals);
    await expectRow(globals);
    const row = [refresh(globals), button(globals, 'Csv'), button(globals, 'Xlsx')];
    const before = main().getAllByRole('button').at(-4);
    before?.focus();
    await waitFor(() => expect(before).toHaveFocus());
    await expectStops(row);
  },
};

/** AC-NFR-01 AC-10: the row alone, because an error made by a press is not repeated here. */
export const FailedShown: Story = {
  render: () => (
    <main>
      <h1>CSV</h1>
      <ActionRow
        failure={1}
        isRefreshing={false}
        onRefresh={() => undefined}
        onSave={() => undefined}
      />
    </main>
  ),
  play: async ({ globals }) => {
    await expect(main().getByRole('alert')).toHaveTextContent(
      texts(globals)('statistics.export.failed'),
    );
    await expectRow(globals);
  },
};
