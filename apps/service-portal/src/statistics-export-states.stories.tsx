import type { AnalyticsSummary } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor } from 'storybook/test';
import { answers, heading, main, Portal, type Globals } from './portal-story-kit.tsx';
import { allButtons, button, noButtons } from './statistics/export-story-kit.tsx';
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
  helpOnPage,
  never,
  ok,
  PATIENCE,
  refresh,
  table,
  textOf,
  visit,
} from './statistics/story-kit.tsx';
import { executor, platformAdmin, texts } from './story-kit.tsx';

/** stage2-report-export AC-09 AC-NFR-01, stage2-report-pdf AC-07 AC-NFR-01: when files can be saved. */
const PATH = '/statistics?period=2026-01';
const meta: Meta<typeof Portal> = {
  title: 'Portal/Statistics export states',
  component: Portal,
  args: { path: PATH },
  parameters: { forced: true, windows: [[320, 800]], axeAt: [320] },
  afterEach: helpOnPage,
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
      '/admin/cities',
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
    await allButtons(globals);
  },
};

export const FilterLoading: Story = {
  beforeEach: visit((query) => (query.has('districtId') ? never() : ok(january))),
  play: async ({ globals }) => {
    await allButtons(globals);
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
  parameters: { noHelp: true },
  beforeEach: visit(byPart, executor),
  play: async ({ globals }) => {
    await screen.findByRole('heading', { name: texts(globals)('portal.noAccess.title') });
    await noButtons(globals);
  },
};

const expectRow = async (globals: Globals) => {
  const names = main().getAllByRole('button').slice(-4).map(textOf);
  await expect(names).toEqual(
    globals.locale === 'en'
      ? ['Refresh', 'Download CSV', 'Download XLSX', 'Download PDF']
      : ['Оновити', 'Завантажити CSV', 'Завантажити XLSX', 'Завантажити PDF'],
  );
};
/** AC-09 E-6: what the page shows can be saved, whatever is said about it. */
const savable = (summary: AnalyticsSummary): Story => ({
  beforeEach: visit(() => ok(summary)),
  play: async ({ globals }) => {
    await allButtons(globals);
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
    await allButtons(globals);
    await expectRow(globals);
    const files = (['Csv', 'Xlsx', 'Pdf'] as const).map((format) => button(globals, format));
    const row = [refresh(globals), ...files];
    const before = main().getAllByRole('button').at(-5);
    before?.focus();
    await waitFor(() => expect(before).toHaveFocus());
    await expectStops(row);
  },
};

/** AC-NFR-01 AC-10: the row alone, because what a press does is not repeated here. */
const rowAlone = (state: { failure?: number; isMaking: boolean }) => (
  <main>
    <h1>CSV</h1>
    <ActionRow
      {...state}
      isRefreshing={false}
      onRefresh={() => undefined}
      onSave={() => undefined}
    />
  </main>
);
/** stage2-report-pdf AC-08 AC-NFR-01 */
export const PreparingShown: Story = {
  parameters: { noHelp: true },
  render: () => rowAlone({ isMaking: true }),
  play: async ({ globals }) => {
    await expectRow(globals);
    await expect(button(globals, 'Pdf')).toHaveAttribute('aria-busy', 'true');
    await expect(main().getByRole('status')).toHaveTextContent(
      texts(globals)('statistics.export.preparingPdf'),
    );
  },
};
export const FailedShown: Story = {
  parameters: { noHelp: true },
  render: () => rowAlone({ failure: 1, isMaking: false }),
  play: async ({ globals }) => {
    await expect(main().getByRole('alert')).toHaveTextContent(
      texts(globals)('statistics.export.failed'),
    );
    await expectRow(globals);
  },
};
