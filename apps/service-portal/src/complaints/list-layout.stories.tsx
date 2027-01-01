import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { cityB, controller, executor, platformAdmin, portalAdmin } from '../story-kit.tsx';
import {
  answersWith,
  DAY,
  HOUR,
  late,
  LIST_LOOK,
  longEntry,
  numbered,
  shownEntries,
  shows,
  showsSixty,
} from './list-story-kit.tsx';
import {
  address,
  button,
  fakeServer,
  ID,
  page,
  Pages,
  press,
  refuse,
  setClock,
  setLanguage,
  text as t,
  type FakeServer,
} from './story-kit.tsx';

let server: FakeServer;
const meta: Meta<typeof Pages> = {
  title: 'Portal/List layout',
  component: Pages,
  args: { me: portalAdmin, path: '/complaints' },
  beforeEach: ({ globals }) => {
    setLanguage(globals);
    server = fakeServer();
    return setClock().restore;
  },
  render: (args) => <Pages {...args} server={server} />,
};
export default meta;
type Story = StoryObj<{ me: typeof portalAdmin; path: string }>;
const PHONE = { windowSize: { width: 360, height: 640 } };

const several = () =>
  void shows(server, [
    late(1, 3 * DAY, { status: 'IN_PROGRESS', isPriority: true, assigned: 'ME' }),
    numbered(2, { status: 'IN_PROGRESS', reopened: true, assigned: 'OTHER' }),
    numbered(3, { status: 'CLOSED', closedAt: '2026-12-29T10:00:00Z' }),
    numbered(4),
  ]);
const columns = () => [
  ...[t('complaint.page'), t('queue.filter.status'), t('list.place'), t('list.dates')],
];
const UNIT = /Дорожня служба|Road service/;

/** Each fact in its column. */
async function expectTable(name: string, hasUnit: boolean) {
  const table = await page().findByRole('table', { name });
  await expect(
    within(table)
      .getAllByRole('columnheader')
      .map((it) => it.textContent),
  ).toEqual(columns());
  await expect(page().queryByRole('list', { name })).toBeNull();
  await expect(page().getByText(t('list.priorityFirst'))).toBeVisible();
  const all = await shownEntries(name);
  const numbers = all.map((row) => within(row).getByRole('rowheader').querySelector('a'));
  await expect(numbers.map((link) => link?.textContent)).toEqual(
    [100001, 100002, 100003, 100004].map((number) => t('complaint.pageNumber', { number })),
  );
  const cells = all.map((row) => [...row.children].map((cell) => cell.textContent ?? ''));
  const [first, second, third, fourth] = cells;
  await expect(first?.[0]).toContain(t('queue.assigned.ME'));
  await expect(second?.[0]).toContain(t('queue.assigned.OTHER'));
  await expect(first?.[1]).toBe(t('complaint.status.IN_PROGRESS') + t('queue.label.priority'));
  await expect(all[0]?.children[1]?.querySelectorAll('svg').length).toBeGreaterThan(1);
  await expect(second?.[1]).toBe(t('complaint.status.IN_PROGRESS') + t('reopening.mark'));
  await expect(fourth?.[1]).toBe(t('complaint.status.OPEN'));
  for (const [, , place, dates] of cells) {
    await expect(place).toMatch(/Покриття доріг|Road surfacing/);
    await expect(place).toMatch(/Центральна, 6|Tsentralna Street, 6/);
    await expect(place).toMatch(/Західний район|West District/);
    if (hasUnit) await expect(place).toMatch(UNIT);
    else await expect(place).not.toMatch(UNIT);
    await expect(dates).toMatch(/Подано|Submitted/);
    await expect(dates).toMatch(/Термін до|Deadline/);
  }
  await expect(third?.[3]).toMatch(/Вирішено|Resolved/);
  await expect(first?.[3]).toContain(t('list.overdue', { count: 3 }));
  const head = within(table).getAllByRole('columnheader')[0]!;
  await expect(getComputedStyle(head).position).toBe('static');
}

/** stage1-look-lists AC-01 D-05: the whole width of a large window is not for one table. */
export const Columns: Story = {
  parameters: { ...LIST_LOOK, windowSize: { width: 1920, height: 1000 } },
  beforeEach: several,
  play: async () => {
    await expectTable(t('queue.title'), true);
    const { width } = document.querySelector('main')!.getBoundingClientRect();
    await expect(width).toBeGreaterThan(960);
    await expect(width).toBeLessThanOrEqual(1200);
  },
};
export const ColumnsOfOneUnit: Story = {
  args: { me: { ...executor, units: executor.units.slice(0, 1) } },
  beforeEach: several,
  play: async () => expectTable(t('queue.title'), false),
};
/** stage1-look-lists AC-01 D-14 */
export const ColumnsUnrouted: Story = {
  args: { path: '/complaints/unrouted' },
  beforeEach: several,
  play: async () => expectTable(t('queue.unrouted'), false),
};

const cards: Story['play'] = async () => {
  const all = await shownEntries(t('queue.title'));
  await expect(page().queryByRole('table')).toBeNull();
  await expect(page().queryByRole('columnheader')).toBeNull();
  await expect(page().getByText(t('list.priorityFirst'))).toBeVisible();
  await expect(all).toHaveLength(4);
  for (const fact of [
    ...[t('queue.label.priority'), t('queue.assigned.ME'), t('list.overdue', { count: 3 })],
    ...[t('complaint.status.IN_PROGRESS'), UNIT, /Подано|Submitted/, /Термін до|Deadline/],
    ...[/Покриття доріг|Road surfacing/, /Центральна, 6|Street, 6/, /Західний район|West District/],
  ]) {
    await expect(all[0]).toHaveTextContent(fact);
  }
  await expect(all[1]).toHaveTextContent(t('reopening.mark'));
  await expect(all[1]).toHaveTextContent(t('queue.assigned.OTHER'));
  await expect(all[2]).toHaveTextContent(/Вирішено 29|Resolved 29|Вирішено: 29/);
  for (const card of all) {
    const { height } = within(card).getByRole('link').getBoundingClientRect();
    await expect(height).toBeGreaterThanOrEqual(43.9);
  }
};
/** stage1-look-lists AC-02 */
export const Cards360: Story = { parameters: PHONE, beforeEach: several, play: cards };
export const Cards1023: Story = {
  parameters: { windowSize: { width: 1023, height: 768 } },
  beforeEach: several,
  play: cards,
};

/** stage1-look-lists AC-03 AC-04 AC-NFR-01: the runner presses with a real mouse after this. */
export const RowPress: Story = {
  args: { path: '/complaints?priority=false' },
  parameters: { presses: true },
  beforeEach: () =>
    void server.port.listComplaints.mockImplementation((_filters, cursor) =>
      cursor
        ? answersWith([numbered(4), numbered(5)])
        : answersWith([numbered(1), numbered(2), numbered(3)], 'next'),
    ),
  play: async () => {
    const [, second] = await shownEntries(t('queue.title'));
    await userEvent.click(second!.querySelector('td:last-child')!);
    const back = await page().findByRole('link', { name: t('queue.card.back') });
    await expect(address.current).toMatch(/^\/complaints\/0/);
    await userEvent.click(back);
    // The browser goes back too, one step for each press.
    for (const place of ['td:last-child', 'a']) {
      const [, again] = await shownEntries(t('queue.title'));
      await expect(address.current).toBe('/complaints?priority=false');
      await userEvent.click(again!.querySelector(place)!);
      await page().findByRole('link', { name: t('queue.card.back') });
      address.back();
    }
    await shownEntries(t('queue.title'));
    await expect(address.current).toBe('/complaints?priority=false');
  },
};

const FIELDS = ['cityId', 'status', 'priority', 'categoryId', 'districtId', 'unitId', 'from', 'to'];
const seen = () =>
  [
    ...page()
      .getByRole('region', { name: t('queue.filter.title') })
      .querySelectorAll('[name]'),
  ]
    .filter((field) => field.checkVisibility())
    .map((field) => field.getAttribute('name'));
/** Which fields are in sight, closed and open. */
const filtersOf =
  (closed: readonly string[], open: readonly string[], isUnrouted = false): Story['play'] =>
  async () => {
    const all = await shownEntries(t(isUnrouted ? 'queue.unrouted' : 'queue.title'));
    const toggle = await button(t('queue.filter.title'));
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(seen()).toEqual(closed);
    if (innerWidth >= 1024)
      await expect(all[0]!.getBoundingClientRect().top).toBeLessThan(innerHeight - 44);
    await userEvent.click(toggle);
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle).toHaveFocus();
    await expect(seen()).toEqual(open);
  };
const without = (...names: string[]) => FIELDS.filter((name) => !names.includes(name));
const IN_SIGHT = ['status', 'priority', 'categoryId'];
const SMALL = { windowSize: { width: 1024, height: 768 } };

/** stage1-look-lists AC-04 D-06 */
export const FiltersExecutor: Story = {
  args: { me: executor },
  parameters: SMALL,
  play: filtersOf([...IN_SIGHT, 'mine'], [...without('cityId'), 'mine']),
};
export const FiltersController: Story = {
  args: { me: controller },
  parameters: { ...SMALL, header: true, windows: LIST_LOOK.windows },
  play: filtersOf(IN_SIGHT, without('cityId')),
};
export const FiltersPlatformAdmin: Story = {
  args: { me: platformAdmin },
  parameters: SMALL,
  play: async (context) => {
    await filtersOf(['cityId', ...IN_SIGHT], FIELDS)!(context);
    await expect(page().getByLabelText(t('queue.filter.category'))).toBeDisabled();
    await expect(page().getByText(t('queue.filter.needsCity'))).toBeVisible();
  },
};
export const FiltersUnrouted: Story = {
  args: { path: '/complaints/unrouted' },
  parameters: SMALL,
  play: filtersOf(IN_SIGHT, without('cityId', 'unitId'), true),
};
export const FiltersPhone: Story = {
  args: { me: executor },
  parameters: PHONE,
  play: filtersOf([], [...without('cityId'), 'mine']),
};

/** stage1-look-lists AC-05 D-07: the panel is closed also when the other list opens. */
export const ClosedOnOtherList: Story = {
  play: async () => {
    await shownEntries(t('queue.title'));
    await press(t('queue.filter.title'));
    await expect(seen()).toContain('districtId');
    const menu = within(screen.getByRole('navigation', { name: t('portal.menu') }));
    await userEvent.click(menu.getByRole('link', { name: t('queue.unrouted') }));
    await shownEntries(t('queue.unrouted'));
    await expect(await button(t('queue.filter.title'))).toHaveAttribute('aria-expanded', 'false');
    await expect(seen()).toEqual(IN_SIGHT);
  },
};

const HIDDEN = `/complaints?districtId=${ID}&from=2026-12-01&to=2026-12-29`;
const hidden =
  (path: string, number: number): Story['play'] =>
  async () => {
    const name = number ? t('list.filtersSet', { number }) : t('queue.filter.title');
    const expectClosed = async () => {
      await expect(await button(name)).toHaveAttribute('aria-expanded', 'false');
      await expect(await button(t('queue.filter.clear'))).toBeVisible();
    };
    await shownEntries(t('queue.title'));
    await expectClosed();
    await press(name);
    const [first] = await shownEntries(t('queue.title'));
    await userEvent.click(first!.querySelector('a')!);
    await userEvent.click(await page().findByRole('link', { name: t('queue.card.back') }));
    await shownEntries(t('queue.title'));
    await expect(address.current).toBe(path);
    await expectClosed();
  };
/** stage1-look-lists AC-05 D-07 */
export const HiddenFilters: Story = { args: { path: HIDDEN }, play: hidden(HIDDEN, 3) };
export const HiddenFiltersPhone: Story = { ...HiddenFilters, parameters: PHONE };
const STATUS = '/complaints?status=CLOSED';
export const SeenFilter: Story = { args: { path: STATUS }, play: hidden(STATUS, 0) };
export const SeenFilterPhone: Story = {
  ...{ args: { path: STATUS }, parameters: PHONE },
  play: hidden(STATUS, 1),
};
export const OptionsFail: Story = {
  parameters: PHONE,
  beforeEach: () =>
    void server.port.listComplaintUnits.mockImplementation(() =>
      refuse(503, 'SERVICE_UNAVAILABLE'),
    ),
  play: async () => {
    await shownEntries(t('queue.title'));
    await expect(await page().findByRole('alert')).toBeVisible();
    await expect(await button(t('queue.filter.title'))).toHaveAttribute('aria-expanded', 'false');
    server.port.listComplaintUnits.mockResolvedValue({ items: [] });
    await press(t('state.retry'));
    await waitFor(() => expect(page().queryByRole('alert')).toBeNull());
  },
};

/** stage1-look-lists AC-NFR-01: the walk with the Tab key, and one link for each entry. */
export const Keyboard: Story = {
  parameters: { header: true, focusAt: [[1024, 768]] },
  beforeEach: () => void showsSixty(server),
  play: async () => {
    const first = await shownEntries(t('queue.title'));
    await expect(first).toHaveLength(50);
    await press(t('complaint.more'));
    await waitFor(async () => expect(await shownEntries(t('queue.title'))).toHaveLength(60));
    const all = await shownEntries(t('queue.title'));
    for (const one of all) await expect(within(one).getAllByRole('link')).toHaveLength(1);
    await expect(within(all[50]!).getByRole('link')).toHaveFocus();
  },
};

/** stage1-look-lists AC-NFR-02 */
export const LongNames100: Story = {
  parameters: LIST_LOOK,
  beforeEach: () => void shows(server, [longEntry(), numbered(2)]),
  play: async () => {
    const [long] = await shownEntries(t('queue.title'));
    await expect(long).toHaveTextContent('W'.repeat(100));
    await press(t('queue.filter.title'));
  },
};

const named = (uk: string, en: string) => ({ uk, en });
/** What a working day looks like: names as cities write them, and every state. */
export const WorkingDay: Story = {
  parameters: { windows: LIST_LOOK.windows },
  beforeEach: () =>
    void shows(server, [
      late(41, 5 * DAY, {
        ...{ status: 'IN_PROGRESS', isPriority: true, assigned: 'OTHER' },
        category: {
          id: 'lifts',
          name: named('Ліфти та внутрішньобудинкові мережі', 'Lifts and networks inside buildings'),
        },
        object: {
          type: 'BUILDING',
          title: named(
            'проспект Академіка Володимира Глушкова, 24/2',
            'Akademika Volodymyra Hlushkova Avenue, 24/2',
          ),
          detail: named('під’їзд 3', 'entrance 3'),
          districtName: named('Західний район', 'West District'),
        },
      }),
      late(52, 2 * HOUR, { isPriority: true, reopened: true }),
      numbered(67, { status: 'IN_PROGRESS', assigned: 'ME' }),
      numbered(70),
      numbered(71, { unit: null }),
    ]),
  play: async () => {
    const all = await shownEntries(t('queue.title'));
    await expect(all).toHaveLength(5);
    await expect(all[0]).toHaveTextContent(t('list.overdue', { count: 5 }));
    await expect(all[1]).toHaveTextContent(t('list.overdueToday'));
  },
};

const [WIDE, NARROW, LEAST] = [[1280, 800] as const, [1023, 768] as const, [1024, 768] as const];
const over = (focus: string) => ({
  ...{ focus, from: WIDE, to: NARROW, then: focus },
  on: [{ to: LEAST, then: focus }],
});
/** stage1-look-lists AC-NFR-02 spec 4.5: the focus and what is typed over 1024 px. */
export const AcrossWidths: Story = {
  args: { path: '/complaints?from=2026-12-01' },
  parameters: {
    halfTyped: 'main [name="to"]',
    across: [
      ...[over('main [data-entry]:nth-child(2) a'), over('main section button')],
      ...[over('main [name="from"]'), over('main [name="categoryId"]')],
    ],
  },
  beforeEach: several,
  play: async () => {
    await shownEntries(t('queue.title'));
    await press(t('list.filtersSet', { number: 1 }));
    await expect(page().getByLabelText(t('queue.filter.from'))).toHaveValue('2026-12-01');
  },
};
/** The panel is closed, and opens for the field that has the focus. */
export const AcrossWidthsClosed: Story = {
  parameters: { across: [over('main [name="categoryId"]')] },
  beforeEach: several,
  play: async () => {
    await shownEntries(t('queue.title'));
    await expect(seen()).toEqual(IN_SIGHT);
  },
};

/** stage3-disabled-city AC-05 O-4: one answer fills three fields, for a disabled city as for others. */
const DISABLED_CITY = { ...cityB, enabled: false };
const valuesOf = (label: string) =>
  within(page().getByLabelText(label))
    .getAllByRole('option')
    .map(({ textContent }) => textContent)
    .slice(1);
const offersFilters =
  (isUnrouted = false): Story['play'] =>
  async () => {
    const title = isUnrouted ? t('queue.unrouted') : t('queue.title');
    const [first] = await shownEntries(title);
    await press(t('queue.filter.title'));
    await waitFor(() => expect(valuesOf(t('queue.filter.category'))).toHaveLength(3));
    await expect(valuesOf(t('queue.filter.district'))).toHaveLength(2);
    const units = page().queryByLabelText(t('queue.filter.unit'));
    if (isUnrouted) await expect(units).toBeNull();
    else await expect(valuesOf(t('queue.filter.unit')).length).toBeGreaterThan(0);
    await expect(first).toHaveTextContent(/Західний район|West District/);
    await expect(server.port.listCategories).not.toHaveBeenCalled();
    await expect(server.port.listDistricts).not.toHaveBeenCalled();
  };
const offPublicList = () => {
  server.port.listCategories.mockImplementation(() => refuse(404, 'NOT_FOUND'));
  server.port.listDistricts.mockImplementation(() => refuse(404, 'NOT_FOUND'));
};
const ofDisabledCity = { ...portalAdmin, city: DISABLED_CITY };
export const FiltersOfDisabledCity: Story = {
  args: { me: ofDisabledCity },
  beforeEach: offPublicList,
  play: offersFilters(),
};
export const FiltersOfDisabledCityUnrouted: Story = {
  args: { me: ofDisabledCity, path: '/complaints/unrouted' },
  beforeEach: offPublicList,
  play: offersFilters(true),
};
export const FiltersOfOpenCity: Story = { play: offersFilters() };
export const FiltersOfOpenCityUnrouted: Story = {
  args: { path: '/complaints/unrouted' },
  play: offersFilters(true),
};
export const FiltersByPlatformAdmin: Story = {
  args: { me: platformAdmin, path: `/complaints?cityId=${ID}` },
  beforeEach: offPublicList,
  play: async (context) => {
    await offersFilters()!(context);
    await expect(server.port.listComplaintUnits).toHaveBeenCalledWith(ID, expect.anything());
  },
};

const CHOSEN = `/complaints?categoryId=${ID}&districtId=${ID}`;
/** What is chosen stays, and the list does too. */
export const FiltersUnavailable: Story = {
  args: { me: ofDisabledCity, path: CHOSEN },
  beforeEach: () =>
    void server.port.listComplaintUnits.mockImplementation(() =>
      refuse(502, 'UPSTREAM_UNAVAILABLE'),
    ),
  play: async () => {
    await expect(await page().findByRole('alert')).toBeVisible();
    await expect(await button(t('state.retry'))).toBeVisible();
    await expect(await shownEntries(t('queue.title'))).toHaveLength(1);
    await expect(address.current).toBe(CHOSEN);
    await press(t('list.filtersSet', { number: 1 }));
    for (const label of ['queue.filter.category', 'queue.filter.district'] as const) {
      const field = page().getByLabelText<HTMLSelectElement>(t(label));
      await expect(field.selectedOptions[0]).toHaveTextContent(t('queue.assigned.unknown'));
    }
  },
};
