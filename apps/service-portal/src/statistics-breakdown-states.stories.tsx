import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { heading, main, now, Portal, type Globals } from './portal-story-kit.tsx';
import { january, NORTH, preparing } from './statistics/story-data.ts';
import { button } from './statistics/export-story-kit.tsx';
import {
  asked,
  byPart,
  down,
  expectStops,
  field,
  helpOnPage,
  isEnglish,
  never,
  ok,
  partRows,
  partTable,
  PATIENCE,
  refresh,
  rowsOf,
  table,
  visit,
} from './statistics/story-kit.tsx';
import { texts } from './story-kit.tsx';

/** stage2-statistics-breakdown AC-10 AC-NFR-02: the page while parts are read, prepared or absent. */
const PATH = '/statistics?period=2026-01';
const FILTERED = `${PATH}&districtId=${NORTH}`;
const meta: Meta<typeof Portal> = {
  title: 'Portal/Statistics by district and department states',
  component: Portal,
  args: { path: PATH },
  parameters: { forced: true, windows: [[320, 800]], axeAt: [320] },
  afterEach: helpOnPage,
};
export default meta;
type Story = StoryObj<typeof Portal>;

const noFields = async (globals: Globals) => {
  const t = texts(globals);
  await expect(screen.queryByRole('combobox', { name: t('statistics.district') })).toBeNull();
  await expect(screen.queryByRole('combobox', { name: t('statistics.department') })).toBeNull();
};
const noParts = async (globals: Globals) => {
  const t = texts(globals);
  const page = screen.getByRole('main');
  await expect(page).not.toHaveTextContent(t('statistics.byDistrict'));
  await expect(page).not.toHaveTextContent(t('statistics.byDepartment'));
  await expect(page).not.toHaveTextContent(t('statistics.transferred'));
};

/** AC-10: nothing of the earlier choice stands under the new one, and the focus stays. */
export const LoadingFilter: Story = {
  beforeEach: visit((query) => (query.has('districtId') ? never() : ok(january))),
  play: async ({ globals }) => {
    await partTable(globals, 'statistics.byDistrict');
    const district = field(globals, 'district');
    district.focus();
    await userEvent.selectOptions(district, NORTH);
    await expect(main().getByText(texts(globals)('common.loading'))).toBeVisible();
    await expect(screen.queryByRole('table')).toBeNull();
    await noParts(globals);
    await expect(district).toBeVisible();
    await expect(district).toHaveValue(NORTH);
    await expect(district).toHaveFocus();
  },
};

/** AC-10: the notice of 11b says it all. The address keeps the choice. */
export const PreparingWithFilter: Story = {
  args: { path: FILTERED },
  beforeEach: visit(() => ok(preparing)),
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(t('statistics.title'));
    await expect(await main().findByText(t('statistics.preparing'))).toBeVisible();
    await expect(screen.queryByRole('table')).toBeNull();
    await noFields(globals);
    await noParts(globals);
    await expect(main().queryByText(t('statistics.partsUnavailable'))).toBeNull();
    await expect(now()).toBe(FILTERED);
  },
};

/** AC-10 D-05: the figures of the city stay. "Try again" reads again and does not lose the focus. */
let isBack = false;
export const WithoutBreakdown: Story = {
  beforeEach: () => {
    isBack = false;
    return visit(() => ok(isBack ? january : { ...january, breakdown: null }))();
  },
  play: async ({ globals }) => {
    const t = texts(globals);
    await expect(rowsOf(await table(globals))).toHaveLength(6);
    const alert = main().getByRole('alert');
    await expect(alert).toHaveTextContent(
      isEnglish(globals)
        ? 'Districts and departments are temporarily unavailable.'
        : 'Райони та служби тимчасово недоступні.',
    );
    await noFields(globals);
    await noParts(globals);
    const retry = within(alert).getByRole('button', { name: t('state.retry') });
    await userEvent.click(retry);
    await waitFor(() => expect(asked()).toHaveLength(2));
    // Still without them: the button stays where it is.
    await expect(retry).toHaveFocus();
    isBack = true;
    await waitFor(() => expect(refresh(globals)).not.toHaveAttribute('aria-busy'));
    await userEvent.click(retry);
    await partTable(globals, 'statistics.byDistrict');
    await expect(field(globals, 'district')).toHaveFocus();
    await expect(main().queryByRole('alert')).toBeNull();
    await expect(asked()).toHaveLength(3);
  },
};

/** AC-10: the figures of the city never stand in for those of a district. */
export const UnavailableWithFilter: Story = {
  args: { path: FILTERED },
  beforeEach: visit(down),
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(t('statistics.title'));
    const alert = await main().findByRole('alert', undefined, PATIENCE);
    await expect(alert).toHaveTextContent(t('problem.temporary'));
    await expect(within(alert).getByRole('button', { name: t('state.retry') })).toBeVisible();
    await expect(screen.queryByRole('table')).toBeNull();
    await expect(screen.getByRole('main')).not.toHaveTextContent(/\d%/);
    await expect(now()).toBe(FILTERED);
  },
};

/** AC-10: the last figures and rows stay. */
export const RefreshFailsFiltered: Story = {
  args: { path: FILTERED },
  beforeEach: visit((query) => (asked().length > 1 ? down() : byPart(query))),
  play: async ({ globals }) => {
    const rows = partRows(await partTable(globals, 'statistics.byDepartment'));
    const figures = rowsOf(await table(globals));
    await userEvent.click(refresh(globals));
    const alert = await main().findByRole('alert', undefined, PATIENCE);
    await expect(alert).toHaveTextContent(texts(globals)('problem.temporary'));
    await expect(partRows(await partTable(globals, 'statistics.byDepartment'))).toEqual(rows);
    await expect(rowsOf(await table(globals))).toEqual(figures);
    await expect(refresh(globals)).toHaveFocus();
    await expect(now()).toBe(FILTERED);
  },
};

/** AC-NFR-02: fields, names of rows and "Refresh", in the order of the page. */
export const Keyboard: Story = {
  beforeEach: visit(byPart),
  play: async ({ globals }) => {
    await partTable(globals, 'statistics.byDistrict');
    screen.getByRole('combobox', { name: texts(globals)('statistics.kind.month') }).focus();
    const buttons = main().getAllByRole('button');
    await expect(buttons).toHaveLength(10);
    // Three files come after "Refresh" (stage2-report-export, stage2-report-pdf).
    const files = buttons.splice(-3);
    await expectStops([field(globals, 'district'), field(globals, 'department'), ...buttons]);
    await expect(refresh(globals)).toHaveFocus();
    await expectStops(files);

    const north = main().getByRole('button', { name: isEnglish(globals) ? 'North' : 'Північний' });
    north.focus();
    await userEvent.keyboard('{Enter}');
    await partTable(globals, 'statistics.byDepartment');
    await expect(field(globals, 'district')).toHaveFocus();
    await expect(now()).toBe(FILTERED);
  },
};
export const KeyboardUnavailable: Story = {
  beforeEach: visit(() => ok({ ...january, breakdown: null })),
  play: async ({ globals }) => {
    const t = texts(globals);
    await table(globals);
    screen.getByRole('combobox', { name: t('statistics.kind.month') }).focus();
    const retry = main().getByRole('button', { name: t('state.retry') });
    const files = [button(globals, 'Csv'), button(globals, 'Xlsx'), button(globals, 'Pdf')];
    await expectStops([retry, refresh(globals), ...files]);
    retry.focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(asked()).toHaveLength(2));
    await expect(retry).toHaveFocus();
  },
};
