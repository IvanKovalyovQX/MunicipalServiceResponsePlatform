import type { ProblemCode } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor } from 'storybook/test';
import {
  cityA,
  expectHelp,
  failsWith,
  inPanel,
  never,
  person,
  ready,
  road,
  openCity,
} from './story-kit.tsx';
import { cityUnits, fakeThresholds, north, open, south, unitOf } from './thresholds-story-kit.tsx';
import { ThresholdsPage, type ThresholdsApi } from './thresholds.tsx';

/** stage2-overdue-threshold AC-10: everything but the usual. */
const meta: Meta<typeof ThresholdsPage> = {
  title: 'Admin/Overdue thresholds/States',
  component: ThresholdsPage,
  decorators: [inPanel],
  parameters: {
    ...{ path: `/cities/${cityA.id}/overdue-thresholds`, help: 'overdue-thresholds' },
    ...{ header: true, forced: true, windows: [[320, 800]], axeAt: [320, 1024] },
  },
  afterEach: expectHelp,
  args: { person, cityId: cityA.id, cities: ready([openCity]), api: fakeThresholds() },
};
export default meta;
type Story = StoryObj<typeof ThresholdsPage>;
type Context = Parameters<NonNullable<Story['play']>>[0];

export const Loading: Story = {
  args: { api: fakeThresholds(cityUnits, { listUnits: never }) },
  play: async (context) => {
    const { t, canvas } = open(context);
    await expect(await canvas.findByText(t('common.loading'))).toBeVisible();
    await expect(canvas.queryByRole('article')).toBeNull();
  },
};

/** The page needs both answers, and "Try again" asks for both. */
const failed = (down: 'listUnits' | 'listDepartments'): Story => {
  let isDown = true;
  const works = fakeThresholds();
  const answer = () =>
    isDown ? failsWith(502, 'UPSTREAM_UNAVAILABLE')() : (works[down](cityA.id) as Promise<never>);
  return {
    args: { api: { ...works, [down]: answer } },
    play: async (context) => {
      const { t, canvas, shows } = open(context);
      isDown = true;
      const retry = await canvas.findByRole('button', { name: t('state.retry') });
      await expect(canvas.getByRole('alert')).toHaveTextContent(t('problem.temporary'));
      await expect(canvas.queryByRole('article')).toBeNull();
      isDown = false;
      await userEvent.click(retry);
      await shows(road, south, 1);
    },
  };
};
export const UnitsFailed = failed('listUnits');
export const DepartmentsFailed = failed('listDepartments');

/** Spec 4.3: no old rows beside a message that contradicts them, and the message stays. */
export const SavedAndNotRead: Story = {
  render: (args) => {
    let isDown = false;
    const works = fakeThresholds();
    const own: ThresholdsApi = {
      ...works,
      listUnits: (cityId) =>
        isDown ? failsWith(502, 'UPSTREAM_UNAVAILABLE')() : works.listUnits(cityId),
      changeThreshold: (id, change) => {
        isDown = true;
        return works.changeThreshold(id, change);
      },
    };
    return <ThresholdsPage {...args} api={own} />;
  },
  play: async (context) => {
    const { t, canvas, of, button, type, save, finished } = open(context);
    await userEvent.click(await button(road, north));
    await type('35');
    await save();
    await finished(t('admin.thresholds.saved', of(road, north)));
    await expect(canvas.getByRole('button', { name: t('state.retry') })).toBeVisible();
    await expect(canvas.queryByRole('article')).toBeNull();
  },
};

export const NoDepartments: Story = {
  args: { api: fakeThresholds([], { listDepartments: () => Promise.resolve([]) }) },
  play: async (context) => {
    const { t, canvas } = open(context);
    await expect(await canvas.findByText(t('admin.departments.none'))).toBeVisible();
    await expect(canvas.queryByRole('article')).toBeNull();
  },
};
export const NoDistricts: Story = {
  args: { api: fakeThresholds([]) },
  play: async (context) => {
    const { t, canvas } = open(context);
    await expect(await canvas.findAllByText(t('admin.routes.noDistricts'))).toHaveLength(2);
    await expect(canvas.getAllByRole('article')).toHaveLength(2);
  },
};

const expectUnknown = async (context: Context) => {
  const { t, canvas, heading } = open(context);
  await waitFor(() => expect(heading()).toHaveTextContent(t('admin.unknownCity')));
  await expect(canvas.getByRole('link', { name: t('admin.allCities') })).toBeVisible();
};
export const UnknownCity: Story = {
  parameters: { help: 'header' },
  args: { cityId: '00000000-0000-4000-8000-000000000000' },
  play: expectUnknown,
};
/** stage3-cities AC-07: it was there when the cities were read, and the catalog does not know it. */
const expectNotReady = async (context: Context) => {
  const { t, canvas, heading, locale } = open(context);
  const city = cityA.name[locale];
  await waitFor(() =>
    expect(heading()).toHaveTextContent(t('admin.cityEdit.notReadyTitle', { city })),
  );
  await expect(canvas.getByText(t('admin.cityEdit.notReadyText'))).toBeVisible();
  await expect(canvas.getByRole('button', { name: t('state.retry') })).toBeVisible();
  await expect(canvas.getByRole('link', { name: t('admin.allCities') })).toBeVisible();
};
export const UnpublishedCity: Story = {
  parameters: { help: 'header' },
  args: { api: fakeThresholds([], { listUnits: failsWith(404, 'NOT_FOUND') }) },
  play: expectNotReady,
};

/** The dialog closes, the list is read again and the message says that nothing was saved. */
const closedBy = (status: number, code: ProblemCode, text: 'changed' | 'gone'): Story => ({
  render: (args) => {
    let isRefused = false;
    const works = fakeThresholds();
    const later = cityUnits
      .filter(({ id }) => text === 'changed' || id !== unitOf(road, north).id)
      .map((unit) =>
        unit.id === unitOf(road, north).id ? { ...unit, overdueThresholdPercent: 30 } : unit,
      );
    const own: ThresholdsApi = {
      ...works,
      listUnits: () => Promise.resolve(isRefused ? later : cityUnits),
      changeThreshold: () => {
        isRefused = true;
        return failsWith(status, code)();
      },
    };
    return <ThresholdsPage {...args} api={own} />;
  },
  play: async (context) => {
    const { t, canvas, button, type, save, shows, finished } = open(context);
    await userEvent.click(await button(road, north));
    await type('35');
    await save();
    await finished(t(`admin.thresholds.${text}`));
    if (text === 'changed') await shows(road, north, 30);
    else await expect(canvas.getAllByRole('heading', { level: 3 })).toHaveLength(5);
  },
});
export const ChangedMeanwhile = closedBy(409, 'VERSION_CONFLICT', 'changed');
export const UnitGone = closedBy(404, 'NOT_FOUND', 'gone');

/** Other rules of the server than those of the page. */
export const ValueRefused: Story = {
  args: {
    api: fakeThresholds(cityUnits, {
      changeThreshold: failsWith(400, 'VALIDATION_FAILED', {
        errors: [{ field: 'percent', reason: 'INVALID' }],
      }),
    }),
  },
  play: async (context) => {
    const { t, button, field, type, save } = open(context);
    await userEvent.click(await button(road, north));
    await type('35');
    await save();
    const wrong = new RegExp(t('admin.thresholds.wrong'));
    await waitFor(async () => expect(await field()).toHaveAccessibleDescription(wrong));
    await waitFor(async () => expect(await field()).toHaveFocus());
    await expect(await field()).toHaveValue('35');
  },
};
export const SaveFailed: Story = {
  args: {
    api: fakeThresholds(cityUnits, { changeThreshold: failsWith(500, 'INTERNAL_ERROR') }),
  },
  play: async (context) => {
    const { t, button, dialog, field, type, saveButton } = open(context);
    await userEvent.click(await button(road, north));
    await type('35');
    (await saveButton()).focus();
    await userEvent.keyboard('{Enter}');
    await expect(await (await dialog()).findByRole('alert')).toHaveTextContent(
      t('problem.unknown'),
    );
    await expect(await field()).toHaveValue('35');
    await expect(await saveButton()).toHaveFocus();
  },
};
