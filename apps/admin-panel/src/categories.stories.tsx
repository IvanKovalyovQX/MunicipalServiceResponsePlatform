import type { AdminCategory, Locale } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { CategoriesPage } from './categories.tsx';
import {
  cityA,
  failsWith,
  fakeApi,
  inPanel,
  openCity,
  never,
  person,
  ready,
  repairs,
  road,
  roads,
  texts,
  expectHelp,
  expectNothingListed,
  rowOf,
  rowsIn,
  unreadable,
} from './story-kit.tsx';

const meta: Meta<typeof CategoriesPage> = {
  title: 'Admin/Categories',
  component: CategoriesPage,
  decorators: [inPanel],
  parameters: { help: 'categories' },
  afterEach: expectHelp,
  args: { person, cityId: cityA.id, cities: ready([openCity]), api: fakeApi([roads, repairs]) },
};
export default meta;
type Story = StoryObj<typeof CategoriesPage>;
type Context = Parameters<NonNullable<Story['play']>>[0];

type Action = 'edit' | 'disable' | 'enable' | 'delete';
/** The page as an admin meets it, in the language of the story. */
function open({ canvasElement, globals }: Pick<Context, 'canvasElement' | 'globals'>) {
  const t = texts(globals);
  const canvas = within(canvasElement);
  const locale: Locale = globals.locale === 'en' ? 'en' : 'uk';
  const button = (action: Action, { name }: AdminCategory = roads) =>
    canvas.findByRole('button', { name: `${t(`admin.${action}`)}: ${name[locale]}` });
  const inDialog = async () => within(await canvas.findByRole('dialog'));
  /** Presses the button of an open dialog that does what it asks about. */
  const confirm = async (action: 'disable' | 'delete') =>
    userEvent.click((await inDialog()).getByRole('button', { name: t(`admin.${action}`) }));
  const notice = (text: string) => waitFor(() => expect(canvas.getByText(text)).toBeVisible());
  const noDialog = () => waitFor(() => expect(canvas.queryByRole('dialog')).toBeNull());
  const heading = () => canvas.getByRole('heading', { level: 1 });
  return { t, canvas, locale, button, inDialog, confirm, notice, noDialog, heading };
}

/** AC-03(a): the disabled one too, with its state as text. */
export const List: Story = {
  parameters: { forced: true },
  play: async (context) => {
    const { t, locale } = open(context);
    await rowOf(context.canvasElement, roads.name[locale]);
    const rows = rowsIn(context.canvasElement);
    await expect(rows).toHaveLength(2);
    const [first, second] = rows;
    if (!first || !second) return;
    await expect(within(first).getByRole('rowheader').textContent).toBe(roads.name[locale]);
    await expect(first).toHaveTextContent(roads.examples[locale]);
    await waitFor(() => expect(first).toHaveTextContent(road.name[locale]));
    await expect(within(first).getByText(t('admin.enabled'))).toBeVisible();
    await expect(within(first).getAllByRole('button')).toHaveLength(2);
    await expect(within(second).getByText(t('admin.disabled'))).toBeVisible();
    await expect(within(second).getAllByRole('button')).toHaveLength(3);
  },
};
export const LongTexts: Story = {
  parameters: { axeAt: [1024] },
  args: {
    api: fakeApi([
      {
        ...roads,
        name: { uk: 'Щ'.repeat(80), en: 'W'.repeat(80) },
        examples: { uk: 'Щ'.repeat(200), en: 'W'.repeat(200) },
      },
    ]),
  },
};
export const Loading: Story = { args: { api: fakeApi([], { listCategories: never }) } };
export const CitiesLoading: Story = { args: { cities: { status: 'loading' } } };
export const CitiesFailed: Story = { args: { cities: unreadable } };
export const None: Story = {
  args: { api: fakeApi([]) },
  play: async (context) => {
    const { t, canvas } = open(context);
    await expect(await canvas.findByText(t('admin.noCategories'))).toBeVisible();
    await expect(canvas.getByRole('button', { name: t('admin.add') })).toBeVisible();
  },
};
export const UnknownCity: Story = {
  parameters: { help: 'header' },
  args: { cityId: '00000000-0000-4000-8000-000000000000' },
  play: async (context) => {
    const { t, canvas, heading } = open(context);
    await expect(heading()).toHaveTextContent(t('admin.unknownCity'));
    await expect(canvas.getByRole('link', { name: t('admin.allCities') })).toBeVisible();
  },
};

/** The named requests fail until "Try again" is pressed. */
const failed = (...down: ('listCategories' | 'listDepartments')[]): Story => {
  let isDown = true;
  const orDown =
    <T,>(name: (typeof down)[number], data: T) =>
    () =>
      isDown && down.includes(name)
        ? failsWith(502, 'UPSTREAM_UNAVAILABLE')()
        : Promise.resolve([data]);
  return {
    args: {
      api: fakeApi([], {
        listCategories: orDown('listCategories', roads),
        listDepartments: orDown('listDepartments', road),
      }),
    },
    play: async (context) => {
      const { t, canvas, locale } = open(context);
      isDown = true;
      const retry = await canvas.findByRole('button', { name: t('state.retry') });
      await expect(canvas.getByRole('alert')).toHaveTextContent(t('problem.temporary'));
      await expectHelp(context);
      await expectNothingListed(context.canvasElement);
      isDown = false;
      await userEvent.click(retry);
      // With its main department, which is a request of its own.
      const row = await rowOf(context.canvasElement, roads.name[locale]);
      await expect(row).toHaveTextContent(road.name[locale]);
    },
  };
};
/** AC-03(a): "Try again" shows the whole list when the service is back. */
export const Failed = failed('listCategories', 'listDepartments');
export const DepartmentsFailed = failed('listDepartments');

const waiting: (() => void)[] = [];
/** B-11: Escape twice while the answer is awaited. What went wrong is still shown. */
export const FailedAfterEscape: Story = {
  args: {
    api: fakeApi([roads], {
      changeCategory: () =>
        new Promise((_resolve, reject) => {
          waiting.push(() => void failsWith(502, 'UPSTREAM_UNAVAILABLE')().catch(reject));
        }),
    }),
  },
  play: async (context) => {
    const { t, canvas, button, confirm, noDialog } = open(context);
    waiting.length = 0;
    await userEvent.click(await button('disable'));
    await confirm('disable');
    await waitFor(() => expect(waiting).toHaveLength(1));
    const dialog = canvas.getByRole<HTMLDialogElement>('dialog');
    // What the browser does at the second Escape, without asking.
    dialog.close();
    await waitFor(() => expect(dialog.matches(':modal')).toBe(true));
    waiting[0]?.();
    await expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      t('problem.temporary'),
    );
    await userEvent.click(within(dialog).getByRole('button', { name: t('common.cancel') }));
    await noDialog();
    await userEvent.click(await button('disable'));
    await expect(await canvas.findByRole('dialog')).toBeVisible();
  },
};

/** AC-07(b): with the keyboard. The button that opened the dialog is gone afterwards. */
export const Disabled: Story = {
  args: { api: fakeApi([roads, { ...repairs, enabled: true }]) },
  play: async (context) => {
    const { t, locale, button, inDialog, notice, noDialog, heading } = open(context);
    (await button('disable')).focus();
    await userEvent.keyboard('{Enter}');
    const dialog = await inDialog();
    await expect(dialog.getByRole('heading')).toHaveFocus();
    await expect(dialog.queryByText(t('admin.lastEnabled'))).toBeNull();
    await userEvent.tab();
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    await notice(t('admin.wasDisabled', { name: roads.name[locale] }));
    await noDialog();
    await button('enable');
    await waitFor(() => expect(heading()).toHaveFocus());
  },
};
/** AC-07(b), AC-NFR-01: "Cancel" and Escape change nothing and give the focus back. */
export const LastEnabled: Story = {
  play: async (context) => {
    const { t, button, inDialog, noDialog } = open(context);
    const disable = await button('disable');
    await userEvent.click(disable);
    const dialog = await inDialog();
    await expect(dialog.getByText(t('admin.lastEnabled'))).toBeVisible();
    await userEvent.click(dialog.getByRole('button', { name: t('common.cancel') }));
    await noDialog();
    await expect(disable).toHaveFocus();
    await userEvent.click(disable);
    await inDialog();
  },
};
export const Enabled: Story = {
  args: { api: fakeApi([roads, repairs]) },
  play: async (context) => {
    const { t, locale, button, notice, heading } = open(context);
    await userEvent.click(await button('enable', repairs));
    await notice(t('admin.wasEnabled', { name: repairs.name[locale] }));
    await button('disable', repairs);
    await waitFor(() => expect(heading()).toHaveFocus());
  },
};
export const EnablingFailed: Story = {
  args: { api: fakeApi([repairs], { changeCategory: failsWith(502, 'UPSTREAM_UNAVAILABLE') }) },
  play: async (context) => {
    const { t, button, notice } = open(context);
    await userEvent.click(await button('enable', repairs));
    await notice(t('problem.temporary'));
    await expect(await button('enable', repairs)).toHaveFocus();
  },
};
export const Deleted: Story = {
  args: { api: fakeApi([roads, repairs]) },
  play: async (context) => {
    const { t, locale, button, confirm, notice, noDialog, heading } = open(context);
    await userEvent.click(await button('delete', repairs));
    await confirm('delete');
    await notice(t('admin.deleted', { name: repairs.name[locale] }));
    await noDialog();
    await expect(rowsIn(context.canvasElement)).toHaveLength(1);
    await waitFor(() => expect(heading()).toHaveFocus());
  },
};

type Text = 'admin.tooSoon' | 'admin.hasComplaints' | 'admin.notChecked' | 'problem.temporary';
/** AC-08, AC-09: why it was not deleted stands in the dialog, which stays open. */
const notDeleted = (deleteCategory: () => Promise<never>, text: Text): Story => ({
  args: { api: fakeApi([roads, repairs], { deleteCategory }) },
  play: async (context) => {
    const { t, button, inDialog, confirm } = open(context);
    await userEvent.click(await button('delete', repairs));
    await confirm('delete');
    const dialog = await inDialog();
    await expect(await dialog.findByRole('alert')).toHaveTextContent(t(text));
    await expect(rowsIn(context.canvasElement)).toHaveLength(2);
  },
});
const conflictOf = (field: string) =>
  failsWith(409, 'CONFLICT', { errors: [{ field, reason: 'INVALID' }] });
export const TooSoon = notDeleted(conflictOf('disabledAt'), 'admin.tooSoon');
export const HasComplaints = notDeleted(conflictOf('complaints'), 'admin.hasComplaints');
export const NotChecked = notDeleted(failsWith(503, 'SERVICE_UNAVAILABLE'), 'admin.notChecked');
export const NoAnswer = notDeleted(failsWith(502, 'UPSTREAM_UNAVAILABLE'), 'problem.temporary');

/** AC-10(b): somebody else was faster. */
const overtaken = (error: () => Promise<never>, text: 'admin.changed' | 'admin.gone'): Story => {
  const listCategories = fn(() => Promise.resolve([roads, repairs]));
  const api = fakeApi([], { changeCategory: error, listCategories });
  return {
    args: { api },
    play: async (context) => {
      const { t, button, confirm, notice, noDialog } = open(context);
      await userEvent.click(await button('disable'));
      const before = listCategories.mock.calls.length;
      await confirm('disable');
      await notice(t(text));
      await noDialog();
      await expect(listCategories.mock.calls.length).toBe(before + 1);
    },
  };
};
export const Changed = overtaken(failsWith(409, 'VERSION_CONFLICT'), 'admin.changed');
export const Gone = overtaken(failsWith(404, 'NOT_FOUND'), 'admin.gone');
