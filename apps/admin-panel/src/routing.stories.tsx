import type { Locale } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, fn, userEvent, waitFor, within } from 'storybook/test';
import { RoutingPage, type RoutingApi } from './routing.tsx';
import {
  admin,
  answerAs,
  cityA,
  closedDepartment,
  east,
  failsWith,
  fakeRouting,
  hidden,
  hill,
  inPanel,
  openCity,
  never,
  person,
  ready,
  repair,
  repairs,
  road,
  roads,
  route,
  routed,
  texts,
  unitId,
  units,
  west,
  WholePanel,
  COMPUTER,
  expectBlock,
  expectHelp,
  SIZES,
  unreadable,
} from './story-kit.tsx';

/** One missing route of an enabled category, one of a disabled one, and every mark. */
const city = [
  routed(roads, [
    ...[route(west, road), route(east, null), route(hill, repair, west), route(hidden, repair)],
  ]),
  routed(repairs, [route(west, repair), route(east, repair), route(hill, null)]),
];
const whole = [routed(roads, [route(west, road), route(east, road), route(hidden, null)])];

const PAGE = `/cities/${cityA.id}/routes`;
const meta: Meta<typeof RoutingPage> = {
  title: 'Admin/Routes',
  component: RoutingPage,
  decorators: [inPanel],
  parameters: { path: PAGE, help: 'routes', header: true, forced: true },
  afterEach: expectHelp,
  args: { person, cityId: cityA.id, cities: ready([openCity]), api: fakeRouting(city) },
};
export default meta;
type Story = StoryObj<typeof RoutingPage>;
type Context = Parameters<NonNullable<Story['play']>>[0];
type Named = { readonly name: Record<Locale, string> };

/** The page as an admin meets it, in the language of the story. */
function open({ canvasElement, globals }: Pick<Context, 'canvasElement' | 'globals'>) {
  const t = texts(globals);
  const canvas = within(canvasElement);
  const locale: Locale = globals.locale === 'en' ? 'en' : 'uk';
  const of = (category: Named, district: Named) => ({
    ...{ category: category.name[locale], district: district.name[locale] },
  });
  const buttonName = (category: Named, district: Named) =>
    `${t('admin.routes.change')}: ${category.name[locale]}, ${district.name[locale]}`;
  const button = (category: Named, district: Named) =>
    canvas.findByRole('button', { name: buttonName(category, district) });
  /** The text of one row, without its button. */
  const row = async (category: Named, district: Named) =>
    (await button(category, district)).closest('li')?.textContent;
  const dialog = async () => within(await canvas.findByRole('dialog'));
  const list = async () => (await dialog()).getByRole('combobox', { name: t('admin.routes.unit') });
  const choose = async (value: string) => userEvent.selectOptions(await list(), value);
  const saveButton = async () => (await dialog()).getByRole('button', { name: t('admin.save') });
  const save = async () => userEvent.click(await saveButton());
  const cancel = async () =>
    userEvent.click((await dialog()).getByRole('button', { name: t('common.cancel') }));
  const noDialog = () => waitFor(() => expect(canvasElement.querySelector('dialog')).toBeNull());
  const heading = () => canvas.getByRole('heading', { level: 1 });
  const missing = (number: number) => canvas.findByText(t('admin.routes.missingCount', { number }));
  const filter = () => canvas.findByRole('checkbox', { name: t('admin.routes.onlyMissing') });
  /** The message stands in the window, and the focus at the start of the page. */
  const finished = async (text: string) => {
    await noDialog();
    await waitFor(() => expect(canvas.getByText(text)).toBeVisible());
    await waitFor(() => expect(heading()).toHaveFocus());
    const { top, bottom } = canvas.getByText(text).getBoundingClientRect();
    await expect(top).toBeGreaterThanOrEqual(0);
    await expect(bottom).toBeLessThanOrEqual(window.innerHeight);
  };
  return {
    ...{ t, canvas, locale, of, button, row, dialog, list, choose, saveButton, save, cancel },
    ...{ noDialog, heading, missing, filter, finished },
  };
}
const NONE = 'none';

/** stage1-look-admin AC-05: what each mark says by its icon and colour. Only the word is read. */
const RED = { color: 'rgb(155, 44, 28)', backgroundColor: 'rgb(251, 231, 227)' };
const NEUTRAL = { color: 'rgb(82, 102, 110)', backgroundColor: 'rgb(243, 245, 244)' };
async function expectMarks({ canvas, t }: ReturnType<typeof open>) {
  for (const [text, icon, look, count] of [
    ['admin.routes.missing', 'cross', RED, 2],
    ['admin.disabled', 'cross', NEUTRAL, 1],
    ['admin.routes.hidden', 'eye', NEUTRAL, 1],
    ['admin.routes.differs', 'people', NEUTRAL, 2],
  ] as const) {
    const marks = canvas.getAllByText(t(text));
    await expect(marks).toHaveLength(count);
    for (const mark of marks) {
      await expect(getComputedStyle(mark)).toMatchObject({ ...look, borderTopLeftRadius: '999px' });
      const svg = mark.querySelector('svg');
      await expect(svg).toHaveAttribute('data-icon', icon);
      await expect(svg).toHaveAttribute('aria-hidden', 'true');
    }
  }
  for (const category of canvas.getAllByRole('article')) {
    await expectBlock(category);
    for (const row of within(category).getAllByRole('listitem'))
      await expect(getComputedStyle(row).borderTopWidth).toBe('1px');
  }
}

/** AC-02, AC-06, AC-07: every route with its marks, in the order of the names. */
export const List: Story = {
  parameters: { windows: SIZES },
  play: async (context) => {
    const { t, canvas, locale, row, heading, missing } = open(context);
    await expect(heading()).toHaveTextContent(
      t('admin.routes.title', { city: cityA.name[locale] }),
    );
    await expect(await missing(1)).toBeVisible();
    await expect(canvas.getByText(t('admin.routes.effect'))).toBeVisible();
    await expect(canvas.getByText(t('admin.routes.executors'))).toBeVisible();
    const [first, second] = canvas.getAllByRole('article');
    if (!first || !second) throw new Error('No categories');
    await expect(first).toHaveAccessibleName(roads.name[locale]);
    await expect(first).toHaveTextContent(`${t('admin.department')}: ${road.name[locale]}`);
    await expect(first).not.toHaveTextContent(t('admin.disabled'));
    await expect(second).toHaveAccessibleName(repairs.name[locale]);
    await expect(second).toHaveTextContent(t('admin.disabled'));
    const names = within(first)
      .getAllByRole('heading', { level: 3 })
      .map(({ textContent }) => textContent);
    const order = locale === 'uk' ? [west, hill, east, hidden] : [east, west, hill, hidden];
    await expect(names).toEqual(order.map(({ name }) => name[locale]));

    const change = t('admin.routes.change');
    const differs = t('admin.routes.differs');
    const nowhere = `${t('admin.routes.noUnit')}${t('admin.routes.missing')}`;
    await expect(await row(roads, west)).toBe(`${west.name[locale]}${road.name[locale]}${change}`);
    await expect(await row(roads, east)).toBe(`${east.name[locale]}${nowhere}${change}`);
    const elsewhere = t('admin.routes.otherDistrict', {
      ...{ department: repair.name[locale], district: west.name[locale] },
    });
    await expect(await row(roads, hill)).toBe(
      `${hill.name[locale]}${elsewhere}${differs}${change}`,
    );
    await expect(await row(roads, hidden)).toBe(
      `${hidden.name[locale]}${repair.name[locale]}${t('admin.routes.hidden')}${differs}${change}`,
    );
    await expect(await row(repairs, hill)).toBe(`${hill.name[locale]}${nowhere}${change}`);
    const link = canvas.getByRole('link', { name: t('admin.routes.link') });
    await expect(link).toHaveAttribute('aria-current', 'page');
    const other = canvas.getByRole('link', { name: t('admin.departments.link') });
    await expect(other).not.toHaveAttribute('aria-current');
    await expectMarks(open(context));
  },
};
export const ListOnComputer: Story = { ...List, parameters: COMPUTER };
/** AC-06: also of a disabled category, which the number leaves out. */
export const Filtered: Story = {
  play: async (context) => {
    const { t, canvas, locale, filter, missing } = open(context);
    await userEvent.click(await filter());
    const rows = canvas.getAllByRole('heading', { level: 3 }).map(({ textContent }) => textContent);
    await expect(rows).toEqual([east.name[locale], hill.name[locale]]);
    await expect(canvas.getAllByRole('article')).toHaveLength(2);
    await expect(await missing(1)).toBeVisible();
    await userEvent.click(await filter());
    await expect(canvas.getAllByRole('heading', { level: 3 })).toHaveLength(7);
    await expect(canvas.queryByText(t('admin.routes.noneMissing'))).toBeNull();
  },
};
export const NothingMissing: Story = {
  args: { api: fakeRouting(whole) },
  play: async (context) => {
    const { t, canvas, filter, missing } = open(context);
    await expect(await missing(0)).toBeVisible();
    await userEvent.click(await filter());
    await expect(canvas.getByText(t('admin.routes.noneMissing'))).toBeVisible();
    await expect(canvas.queryByRole('article')).toBeNull();
  },
};
export const Loading: Story = { args: { api: fakeRouting(city, { listUnits: never }) } };
export const CitiesLoading: Story = { args: { cities: { status: 'loading' } } };
export const CitiesFailed: Story = { args: { cities: unreadable } };
export const NoCategories: Story = {
  args: { api: fakeRouting([]) },
  play: async (context) => {
    const { t, canvas } = open(context);
    await expect(await canvas.findByText(t('admin.noCategories'))).toBeVisible();
  },
};
export const NoDistricts: Story = {
  args: { api: fakeRouting([routed(roads, [])], { listUnits: () => Promise.resolve([]) }) },
  play: async (context) => {
    const { t, canvas } = open(context);
    await expect(await canvas.findByText(t('admin.routes.noDistricts'))).toBeVisible();
  },
};
const LONG = { uk: 'Щ'.repeat(80), en: 'W'.repeat(80) };
const LONGER = { uk: 'Ю'.repeat(80), en: 'M'.repeat(80) };
const wide = { ...west, name: LONG };
const longRoute = { ...road, name: LONG };
export const LongTexts: Story = {
  parameters: { windows: SIZES, axeAt: [1024] },
  args: {
    api: fakeRouting(
      [
        routed({ ...roads, name: LONG, enabled: false }, [
          ...[route(wide, longRoute), route(east, longRoute, wide), route(hill, null)],
          route({ ...hidden, name: LONGER }, { ...repair, name: LONG }),
        ]),
      ],
      { listDepartments: () => Promise.resolve([longRoute, { ...repair, name: LONG }]) },
    ),
  },
  play: async (context) => {
    const { button, dialog } = open(context);
    await userEvent.click(await button({ name: LONG }, wide));
    await dialog();
  },
};
/** stage1-look-admin AC-NFR-02: the page itself with long names. */
export const LongNames: Story = { args: LongTexts.args, parameters: LongTexts.parameters };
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
  args: { api: fakeRouting([], { listRouting: failsWith(404, 'NOT_FOUND') }) },
  play: expectNotReady,
};

/** AC-02: the page needs all three answers, and "Try again" asks for every one of them. */
const failed = (down: 'listRouting' | 'listUnits' | 'listDepartments'): Story => {
  let isDown = true;
  const works = fakeRouting(city);
  const answer = () =>
    isDown ? failsWith(502, 'UPSTREAM_UNAVAILABLE')() : (works[down](cityA.id) as Promise<never>);
  return {
    args: { api: { ...works, [down]: answer } },
    play: async (context) => {
      const { t, canvas, row, locale } = open(context);
      isDown = true;
      const retry = await canvas.findByRole('button', { name: t('state.retry') });
      await expect(canvas.getByRole('alert')).toHaveTextContent(t('problem.temporary'));
      await expectHelp(context);
      await expect(canvas.queryByRole('article')).toBeNull();
      isDown = false;
      await userEvent.click(retry);
      await expect(await row(roads, west)).toContain(road.name[locale]);
    },
  };
};
export const RoutesFailed = failed('listRouting');
export const UnitsFailed = failed('listUnits');
export const DepartmentsFailed = failed('listDepartments');

/** AC-03, AC-08, AC-NFR-01: only units of the district are offered, in the order of departments. */
export const Saved: Story = {
  args: { api: fakeRouting(city) },
  play: async (context) => {
    const { t, locale, of, button, row, dialog, list, choose, saveButton, finished } =
      open(context);
    (await button(roads, west)).focus();
    await userEvent.keyboard('{Enter}');
    await expect((await dialog()).getByRole('heading')).toHaveTextContent(
      t('admin.routes.dialogTitle', of(roads, west)),
    );
    await expect(await list()).toHaveValue(unitId(road, west));
    const options = within(await list()).getAllByRole('option');
    await expect(options.map((it) => it.textContent)).toEqual([
      ...[t('admin.routes.chooseUnit'), t('admin.routes.noUnit')],
      ...[road, repair, closedDepartment].map(({ name }) => name[locale]),
    ]);
    await choose(unitId(repair, west));
    // Choosing saves nothing by itself.
    await expect(context.args.api.changeRoute).not.toHaveBeenCalled();
    (await saveButton()).focus();
    await userEvent.keyboard('{Enter}');
    await finished(t('admin.routes.saved', of(roads, west)));
    await expect(await row(roads, west)).toContain(
      `${repair.name[locale]}${t('admin.routes.differs')}`,
    );
    await expect(context.args.api.changeRoute).toHaveBeenCalledWith(roads.id, west.id, {
      ...{ seenUnitId: unitId(road, west), unitId: unitId(repair, west) },
    });
  },
};
/** AC-05, AC-NFR-01: the saved row leaves the filtered list, and the focus is not lost with it. */
export const MissingSet: Story = {
  args: { api: fakeRouting(city) },
  play: async (context) => {
    const { t, canvas, of, button, list, choose, save, filter, missing, finished } = open(context);
    await userEvent.click(await filter());
    await userEvent.click(await button(roads, east));
    await expect(await list()).toHaveValue(NONE);
    // There is no route, so nothing would be removed.
    await expect(canvas.queryByText(t('admin.routes.removalWarning'))).toBeNull();
    await choose(unitId(road, east));
    await save();
    await finished(t('admin.routes.savedMissing', of(roads, east)));
    await expect(await missing(0)).toBeVisible();
    await expect(canvas.getAllByRole('article')).toHaveLength(1);
    await expect(context.args.api.changeRoute).toHaveBeenCalledWith(roads.id, east.id, {
      ...{ seenUnitId: null, unitId: unitId(road, east) },
    });
  },
};
/** AC-05: complaints can wait since before the category was disabled. */
export const MissingSetInDisabled: Story = {
  args: { api: fakeRouting(city) },
  play: async (context) => {
    const { t, of, button, choose, save, finished } = open(context);
    await userEvent.click(await button(repairs, hill));
    await choose(unitId(repair, hill));
    await save();
    await finished(t('admin.routes.savedMissing', of(repairs, hill)));
  },
};
/** Spec 4.2: "No unit" where there is none is saved as any other choice. */
export const NothingToRemove: Story = {
  args: { api: fakeRouting(city) },
  play: async (context) => {
    const { t, of, button, save, finished } = open(context);
    await userEvent.click(await button(roads, east));
    await save();
    await finished(t('admin.routes.saved', of(roads, east)));
  },
};
/** AC-04, AC-NFR-01: a warning first, and "Cancel" or Escape changes nothing. */
export const Removed: Story = {
  args: { api: fakeRouting(city) },
  play: async (context) => {
    const {
      t,
      canvas,
      of,
      button,
      row,
      dialog,
      choose,
      save,
      cancel,
      noDialog,
      missing,
      finished,
    } = open(context);
    const opener = await button(roads, west);
    // The browser asks with this event when a person presses Escape, not when a script does.
    const escape = async () => {
      await fireEvent(await canvas.findByRole('dialog'), new Event('cancel'));
    };
    for (const leave of [cancel, escape]) {
      await userEvent.click(opener);
      const status = (await dialog()).getByRole('status');
      await expect(status).toBeEmptyDOMElement();
      await choose(NONE);
      await expect(status).toHaveTextContent(t('admin.routes.removalWarning'));
      await leave();
      await noDialog();
      await expect(opener).toHaveFocus();
    }
    await expect(context.args.api.changeRoute).not.toHaveBeenCalled();
    await userEvent.click(opener);
    await choose(NONE);
    await save();
    await finished(t('admin.routes.removed', of(roads, west)));
    await expect(await missing(2)).toBeVisible();
    await expect(await row(roads, west)).toContain(
      `${t('admin.routes.noUnit')}${t('admin.routes.missing')}`,
    );
  },
};

/** AC-08: a second "Save" must not remove the route. */
export const UnitRefused: Story = {
  args: {
    api: (() => {
      let isClosed = false;
      const remaining = units.filter(({ departmentId }) => departmentId !== repair.id);
      return fakeRouting(city, {
        listUnits: fn(() => Promise.resolve(isClosed ? remaining : units)),
        changeRoute: fn(() => {
          isClosed = true;
          const errors = [{ field: 'unitId', reason: 'INVALID' as const }];
          return failsWith(400, 'VALIDATION_FAILED', { errors })();
        }),
      });
    })(),
  },
  play: async (context) => {
    const { t, locale, button, list, choose, save } = open(context);
    await userEvent.click(await button(roads, west));
    await choose(unitId(repair, west));
    await save();
    await waitFor(async () => expect(await list()).toHaveFocus());
    await expect(await list()).toHaveAccessibleDescription(t('admin.routes.unitRefused'));
    await expect(await list()).toHaveValue('');
    await waitFor(async () =>
      expect(within(await list()).queryByRole('option', { name: repair.name[locale] })).toBeNull(),
    );
    await save();
    await waitFor(async () =>
      expect(await list()).toHaveAccessibleDescription(t('fieldError.REQUIRED')),
    );
    await expect(context.args.api.changeRoute).toHaveBeenCalledTimes(1);
  },
};
/** AC-08: a unit of another district is shown, and has to be replaced. */
export const OtherDistrict: Story = {
  args: { api: fakeRouting(city) },
  play: async (context) => {
    const { t, button, list, save } = open(context);
    await userEvent.click(await button(roads, hill));
    await expect(await list()).toHaveValue('');
    await save();
    await waitFor(async () => expect(await list()).toHaveFocus());
    await expect(await list()).toHaveAccessibleDescription(t('fieldError.REQUIRED'));
    await expect(context.args.api.changeRoute).not.toHaveBeenCalled();
  },
};

/** AC-10, R-4: what was seen is the route of the opening, whatever the page reads meanwhile. */
export const ChangedBehindDialog: Story = {
  render: (args) => {
    let reads = 0;
    const later = [routed(roads, [route(west, closedDepartment)])];
    const listRouting = () => Promise.resolve((reads += 1) === 1 ? city : later);
    return <RoutingPage {...args} api={{ ...args.api, listRouting }} />;
  },
  args: { api: fakeRouting(city, { changeRoute: fn(failsWith(409, 'VERSION_CONFLICT')) }) },
  play: async (context) => {
    const { t, canvas, locale, button, row, list, choose, save, finished } = open(context);
    await userEvent.click(await button(roads, west));
    await choose(unitId(repair, west));
    // The page behind the dialog shows the new route.
    await waitFor(() => expect(canvas.getAllByText(closedDepartment.name[locale])).toHaveLength(2));
    await expect(await list()).toHaveValue(unitId(repair, west));
    await save();
    await expect(context.args.api.changeRoute).toHaveBeenCalledWith(roads.id, west.id, {
      ...{ seenUnitId: unitId(road, west), unitId: unitId(repair, west) },
    });
    await finished(t('admin.routes.changed'));
    await expect(await row(roads, west)).toContain(closedDepartment.name[locale]);
  },
};
/** AC-10: the category was deleted. */
const listRouting = fn(() => Promise.resolve(city));
export const Gone: Story = {
  args: {
    api: fakeRouting(city, { listRouting: listRouting, changeRoute: failsWith(404, 'NOT_FOUND') }),
  },
  play: async (context) => {
    const { t, button, save, finished } = open(context);
    const { calls } = listRouting.mock;
    const opener = await button(roads, west);
    const shown = calls.length;
    await userEvent.click(opener);
    await waitFor(() => expect(calls.length).toBe(shown + 1));
    await save();
    await finished(t('admin.gone'));
    await expect(calls.length).toBe(shown + 2);
  },
};
/** AC-NFR-01: a general error stays in the dialog, with the button that was used in the window. */
export const NotSaved: Story = {
  args: { api: fakeRouting(city, { changeRoute: failsWith(502, 'UPSTREAM_UNAVAILABLE') }) },
  play: async (context) => {
    const { t, button, dialog, list, choose, saveButton } = open(context);
    await userEvent.click(await button(roads, west));
    await choose(NONE);
    (await saveButton()).focus();
    await userEvent.keyboard('{Enter}');
    await expect(await (await dialog()).findByRole('alert')).toHaveTextContent(
      t('problem.temporary'),
    );
    await expect(await list()).toHaveValue(NONE);
    await expect(await saveButton()).toHaveFocus();
    const { top, bottom } = (await saveButton()).getBoundingClientRect();
    await expect(top).toBeGreaterThanOrEqual(0);
    await expect(bottom).toBeLessThanOrEqual(window.innerHeight);
  },
};
/** Escape and "Cancel" wait for the answer. */
export const Saving: Story = {
  args: { api: fakeRouting(city, { changeRoute: never }) },
  play: async (context) => {
    const { button, dialog, save, cancel } = open(context);
    await userEvent.click(await button(roads, west));
    await save();
    await cancel();
    await dialog();
  },
};
/** Spec 4.3: no old rows beside a message that contradicts them. */
export const SavedAndNotRead: Story = {
  render: (args) => {
    let isDown = false;
    const api: RoutingApi = {
      ...args.api,
      listRouting: () =>
        isDown ? failsWith(502, 'UPSTREAM_UNAVAILABLE')() : Promise.resolve(city),
      changeRoute: () => {
        isDown = true;
        return Promise.resolve(route(west, repair));
      },
    };
    return <RoutingPage {...args} api={api} />;
  },
  play: async (context) => {
    const { t, canvas, of, button, choose, save, finished } = open(context);
    await userEvent.click(await button(roads, west));
    await choose(unitId(repair, west));
    await save();
    await finished(t('admin.routes.saved', of(roads, west)));
    await expect(canvas.getByRole('button', { name: t('state.retry') })).toBeVisible();
    await expect(canvas.queryByRole('article')).toBeNull();
  },
};

/** AC-02: the real addresses. */
export const Links: Story = {
  parameters: { path: `/cities/${cityA.id}` },
  render: () => <WholePanel />,
  beforeEach: () => answerAs(admin),
  play: async (context) => {
    const { t, canvas, locale, row } = open(context);
    const name = cityA.name[locale];
    const follow = async (link: string, title: string) => {
      await userEvent.click(await canvas.findByRole('link', { name: link }));
      const heading = await canvas.findByRole('heading', { level: 1, name: title });
      await waitFor(() => expect(heading).toHaveFocus());
    };
    await follow(t('admin.routes.link'), t('admin.routes.title', { city: name }));
    await expect(await row(roads, west)).toContain(road.name[locale]);
    await follow(t('admin.departments.link'), t('admin.departments.title', { city: name }));
    await follow(t('admin.routes.link'), t('admin.routes.title', { city: name }));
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
    await expect(canvas.queryByRole('link', { name: t('admin.routes.link') })).toBeNull();
  },
};
