import type { AdminDepartment, Locale } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { DepartmentsPage } from './departments.tsx';
import {
  admin,
  answerAs,
  cityA,
  closedDepartment,
  failsWith,
  fakeApi,
  inPanel,
  never,
  person,
  ready,
  repair,
  repairs,
  road,
  roads,
  texts,
  WholePanel,
  expectHelp,
  expectNothingListed,
  rowOf,
  rowsIn,
  unreadable,
  openCity,
} from './story-kit.tsx';

const PAGE = `/cities/${cityA.id}/departments`;
const meta: Meta<typeof DepartmentsPage> = {
  title: 'Admin/Departments',
  component: DepartmentsPage,
  decorators: [inPanel],
  parameters: { path: PAGE, help: 'departments' },
  afterEach: expectHelp,
  args: { person, cityId: cityA.id, cities: ready([openCity]), api: fakeApi([roads, repairs]) },
};
export default meta;
type Story = StoryObj<typeof DepartmentsPage>;
type Context = Parameters<NonNullable<Story['play']>>[0];

const GREEN = { uk: 'Служба озеленення', en: 'Green spaces service' };
/** The page as an admin meets it, in the language of the story. */
function open({ canvasElement, globals }: Pick<Context, 'canvasElement' | 'globals'>) {
  const t = texts(globals);
  const canvas = within(canvasElement);
  const locale: Locale = globals.locale === 'en' ? 'en' : 'uk';
  const button = (action: 'edit' | 'delete', { name }: AdminDepartment = road) =>
    canvas.findByRole('button', { name: `${t(`admin.${action}`)}: ${name[locale]}` });
  /** A deletion interrupts, so its dialog is an alert. */
  const inDialog = async (role: 'dialog' | 'alertdialog' = 'dialog') =>
    within(await canvas.findByRole(role));
  const confirm = async () =>
    userEvent.click(
      (await inDialog('alertdialog')).getByRole('button', { name: t('admin.delete') }),
    );
  const typeNames = async ({ uk, en }: typeof GREEN) => {
    const dialog = await inDialog();
    for (const [label, name] of [
      [t('admin.nameUk'), uk],
      [t('admin.nameEn'), en],
    ] as const) {
      const field = dialog.getByRole('textbox', { name: label });
      await userEvent.clear(field);
      await userEvent.type(field, name);
    }
  };
  const save = async () =>
    userEvent.click((await inDialog()).getByRole('button', { name: t('admin.save') }));
  const notice = (text: string) => waitFor(() => expect(canvas.getByText(text)).toBeVisible());
  const noDialog = () => waitFor(() => expect(canvasElement.querySelector('dialog')).toBeNull());
  const heading = () => canvas.getByRole('heading', { level: 1 });
  const card = (name: string) => rowOf(canvasElement, name);
  return {
    ...{ t, canvas, locale, button, inDialog, confirm, typeNames, save, notice, noDialog },
    ...{ heading, card },
  };
}

/** AC-02: the categories of each department, a disabled one marked. */
export const List: Story = {
  play: async (context) => {
    const { t, canvas, locale, heading, card } = open(context);
    await expect(heading()).toHaveTextContent(
      t('admin.departments.title', { city: cityA.name[locale] }),
    );
    await expect(await card(road.name[locale])).toHaveTextContent(roads.name[locale]);
    await expect(rowsIn(context.canvasElement)).toHaveLength(3);
    await expect(await card(repair.name[locale])).toHaveTextContent(
      t('admin.departments.disabledCategory', { name: repairs.name[locale] }),
    );
    await expect(await card(closedDepartment.name[locale])).toHaveTextContent(
      t('admin.departments.noCategories'),
    );
    const link = canvas.getByRole('link', { name: t('admin.departments.link') });
    await expect(link).toHaveAttribute('aria-current', 'page');
    const other = canvas.getByRole('link', { name: t('admin.departments.categoriesLink') });
    await expect(other).toHaveAttribute('href', `/cities/${cityA.id}`);
    await expect(other).not.toHaveAttribute('aria-current');
  },
};
const LONG = { uk: 'Щ'.repeat(80), en: 'W'.repeat(80) };
export const LongTexts: Story = {
  parameters: { axeAt: [1024] },
  args: {
    api: fakeApi(
      [
        { ...roads, name: LONG },
        { ...roads, id: 'category-long', name: LONG, enabled: false },
      ],
      { listDepartments: () => Promise.resolve([{ ...road, name: LONG }]) },
    ),
  },
  play: async (context) => {
    await open(context).button('delete', { ...road, name: LONG });
    const { scrollWidth, clientWidth } = document.documentElement;
    await expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  },
};
export const Loading: Story = { args: { api: fakeApi([], { listCategories: never }) } };
export const CitiesLoading: Story = { args: { cities: { status: 'loading' } } };
export const CitiesFailed: Story = { args: { cities: unreadable } };
export const None: Story = {
  args: { api: fakeApi([], { listDepartments: () => Promise.resolve([]) }) },
  play: async (context) => {
    const { t, canvas } = open(context);
    await expect(await canvas.findByText(t('admin.departments.none'))).toBeVisible();
    await expect(canvas.getByRole('button', { name: t('admin.departments.add') })).toBeVisible();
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
  args: { api: fakeApi([], { listDepartments: failsWith(404, 'NOT_FOUND') }) },
  play: expectNotReady,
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
      const { t, canvas, locale, card } = open(context);
      isDown = true;
      const retry = await canvas.findByRole('button', { name: t('state.retry') });
      await expect(canvas.getByRole('alert')).toHaveTextContent(t('problem.temporary'));
      await expectHelp(context);
      await expectNothingListed(context.canvasElement);
      isDown = false;
      await userEvent.click(retry);
      // With its categories, which are a request of their own.
      await expect(await card(road.name[locale])).toHaveTextContent(roads.name[locale]);
    },
  };
};
/** AC-02: "Try again" brings back departments and categories, whichever of them failed. */
export const Failed = failed('listCategories', 'listDepartments');
export const DepartmentsFailed = failed('listDepartments');
export const CategoriesFailed = failed('listCategories');

/** AC-03, AC-NFR-01: the notice about executors is in the window, and the focus above it. */
export const Added: Story = {
  args: { api: fakeApi([roads, repairs]) },
  play: async (context) => {
    const page = open(context);
    const { t, canvas, locale, notice, noDialog, heading, card } = page;
    (await canvas.findByRole('button', { name: t('admin.departments.add') })).focus();
    await userEvent.keyboard('{Enter}');
    const dialog = await page.inDialog();
    await expect(dialog.getByRole('heading')).toHaveTextContent(t('admin.departments.newTitle'));
    await expect(dialog.queryByText(t('admin.departments.newName'))).toBeNull();
    await page.typeNames(GREEN);
    await userEvent.keyboard('{Enter}');
    const text = t('admin.departments.added', { name: GREEN[locale] });
    await notice(text);
    await noDialog();
    await waitFor(() => expect(heading()).toHaveFocus());
    const { top, bottom } = canvas.getByText(text).getBoundingClientRect();
    await expect(top).toBeGreaterThanOrEqual(0);
    await expect(bottom).toBeLessThanOrEqual(window.innerHeight);
    await expect(await card(GREEN[locale])).toHaveTextContent(t('admin.departments.noCategories'));
  },
};
/** stage3-new-city-catalog AC-10 ADM-01: nobody can be given to the units before the opening. */
export const AddedNotOpen: Story = {
  args: {
    ...{ api: fakeApi([roads, repairs]) },
    cities: ready([
      { ...openCity, enabled: false, isPublic: false, awaitsOpening: true, hasMap: true },
    ]),
  },
  play: async (context) => {
    const page = open(context);
    const { t, canvas, locale } = page;
    await userEvent.click(await canvas.findByRole('button', { name: t('admin.departments.add') }));
    await page.typeNames(GREEN);
    await userEvent.keyboard('{Enter}');
    await page.notice(t('admin.departments.addedNotOpen', { name: GREEN[locale] }));
    await page.noDialog();
    const other = t('admin.departments.added', { name: GREEN[locale] });
    await expect(canvas.queryByText(other)).toBeNull();
  },
};
/** AC-06: with the version that was seen. */
export const Renamed: Story = {
  args: { api: fakeApi([roads, repairs]) },
  play: async (context) => {
    const page = open(context);
    const { t, locale, button, notice, noDialog, heading, card } = page;
    await userEvent.click(await button('edit'));
    await expect((await page.inDialog()).getByText(t('admin.departments.newName'))).toBeVisible();
    await page.typeNames(GREEN);
    await page.save();
    await notice(t('admin.saved', { name: GREEN[locale] }));
    await noDialog();
    await waitFor(() => expect(heading()).toHaveFocus());
    await expect(await card(GREEN[locale])).toHaveTextContent(roads.name[locale]);
    await expect(context.args.api.changeDepartment).toHaveBeenCalledWith(road.id, {
      ...{ version: road.version, name: GREEN },
    });
  },
};
/** AC-08, AC-NFR-01: the warning is read out with the title; "Cancel" gives the focus back. */
export const Deletion: Story = {
  play: async (context) => {
    const { t, canvas, locale, button, inDialog, noDialog } = open(context);
    const remove = await button('delete');
    await userEvent.click(remove);
    const dialog = await canvas.findByRole('alertdialog');
    await expect(dialog).toHaveAccessibleName(t('admin.departments.deleteTitle'));
    await expect(dialog).toHaveAccessibleDescription(
      t('admin.departments.deleteWarning', { name: road.name[locale] }),
    );
    await userEvent.click(within(dialog).getByRole('button', { name: t('common.cancel') }));
    await noDialog();
    await expect(remove).toHaveFocus();
    await userEvent.click(remove);
    await inDialog('alertdialog');
  },
};
export const Deleted: Story = {
  args: { api: fakeApi([roads, repairs]) },
  play: async (context) => {
    const { t, locale, button, confirm, notice, noDialog, heading } = open(context);
    await userEvent.click(await button('delete', closedDepartment));
    await confirm();
    await notice(t('admin.departments.deleted', { name: closedDepartment.name[locale] }));
    await noDialog();
    await expect(rowsIn(context.canvasElement)).toHaveLength(2);
    await waitFor(() => expect(heading()).toHaveFocus());
  },
};

type Text =
  'admin.departments.usedByCategories' | 'admin.departments.usedByRoutes' | 'problem.temporary';
/** AC-07: why it was not deleted stands in the dialog, which stays open. */
const notDeleted = (error: () => Promise<never>, text: Text, reads: number): Story => {
  const listDepartments = fn(() => Promise.resolve([road, repair]));
  return {
    args: { api: fakeApi([roads], { deleteDepartment: error, listDepartments }) },
    play: async (context) => {
      const { t, button, inDialog, confirm } = open(context);
      await userEvent.click(await button('delete'));
      const before = listDepartments.mock.calls.length;
      await confirm();
      const dialog = await inDialog('alertdialog');
      await expect(await dialog.findByRole('alert')).toHaveTextContent(t(text));
      const pressed = dialog.getByRole('button', { name: t('admin.delete') });
      await expect(pressed).toHaveFocus();
      await waitFor(() => expect(listDepartments.mock.calls.length).toBe(before + reads));
    },
  };
};
const conflictOf = (field: string) =>
  failsWith(409, 'CONFLICT', { errors: [{ field, reason: 'INVALID' }] });
export const UsedByCategories = notDeleted(
  ...([conflictOf('categories'), 'admin.departments.usedByCategories', 1] as const),
);
export const UsedByRoutes = notDeleted(
  ...([conflictOf('routes'), 'admin.departments.usedByRoutes', 1] as const),
);
export const NoAnswer = notDeleted(
  ...([failsWith(502, 'UPSTREAM_UNAVAILABLE'), 'problem.temporary', 0] as const),
);

/** AC-10: somebody else was faster. */
const overtaken = (error: () => Promise<never>, outcome: 'changed' | 'gone'): Story => {
  const listDepartments = fn(() => Promise.resolve([road, repair]));
  return {
    args: { api: fakeApi([roads], { changeDepartment: error, listDepartments }) },
    play: async (context) => {
      const { t, button, save, notice, noDialog, heading } = open(context);
      await userEvent.click(await button('edit'));
      await waitFor(() => expect(listDepartments.mock.calls.length).toBeGreaterThan(1));
      const before = listDepartments.mock.calls.length;
      await save();
      await notice(t(`admin.departments.${outcome}`));
      await noDialog();
      await expect(listDepartments.mock.calls.length).toBe(before + 1);
      await waitFor(() => expect(heading()).toHaveFocus());
    },
  };
};
export const Changed = overtaken(failsWith(409, 'VERSION_CONFLICT'), 'changed');
export const Gone = overtaken(failsWith(404, 'NOT_FOUND'), 'gone');

/** Spec 4.3 (B-02): no old rows beside a message that contradicts them. */
export const DeletedAndNotRead: Story = {
  render: (args) => {
    let isDown = false;
    const api = {
      ...args.api,
      listDepartments: () =>
        isDown ? failsWith(502, 'UPSTREAM_UNAVAILABLE')() : Promise.resolve([road, repair]),
      deleteDepartment: () => {
        isDown = true;
        return Promise.resolve();
      },
    };
    return <DepartmentsPage {...args} api={api} />;
  },
  play: async (context) => {
    const { t, canvas, locale, button, confirm, notice } = open(context);
    await userEvent.click(await button('delete'));
    await confirm();
    await notice(t('admin.departments.deleted', { name: road.name[locale] }));
    await expect(await canvas.findByRole('button', { name: t('state.retry') })).toBeVisible();
    await expectNothingListed(context.canvasElement);
  },
};

/**
 * AC-02: the real addresses. Each link leads to the page of the same city. It ends on the
 * categories.
 */
export const Links: Story = {
  parameters: { path: `/cities/${cityA.id}`, help: 'categories' },
  render: () => <WholePanel />,
  beforeEach: () => answerAs(admin),
  play: async (context) => {
    const { t, canvas, locale } = open(context);
    const city = cityA.name[locale];
    const follow = async (link: 'link' | 'categoriesLink', title: string) => {
      const name = t(`admin.departments.${link}`);
      await userEvent.click(await canvas.findByRole('link', { name }));
      const heading = await canvas.findByRole('heading', { level: 1, name: title });
      await waitFor(() => expect(heading).toHaveFocus());
    };
    await canvas.findByRole('heading', { level: 1, name: t('admin.title', { city }) });
    await follow('link', t('admin.departments.title', { city }));
    const department = await rowOf(context.canvasElement, road.name[locale]);
    await expect(department).toHaveTextContent(roads.name[locale]);
    await expect(rowsIn(context.canvasElement)).toHaveLength(1);
    await follow('categoriesLink', t('admin.title', { city }));
    const category = await rowOf(context.canvasElement, roads.name[locale]);
    await expect(category).toHaveTextContent(road.name[locale]);
    await expect(rowsIn(context.canvasElement)).toHaveLength(1);
  },
};
/** AC-01: staff who are not platform admins. */
export const NoAccess: Story = {
  parameters: { help: 'none' },
  render: () => <WholePanel />,
  beforeEach: () => answerAs({ ...admin, role: 'PORTAL_ADMIN' }),
  play: async (context) => {
    const { t, canvas } = open(context);
    await canvas.findByRole('heading', { level: 1, name: t('admin.noAccessTitle') });
    await expect(canvas.queryByRole('link', { name: t('admin.departments.link') })).toBeNull();
  },
};
