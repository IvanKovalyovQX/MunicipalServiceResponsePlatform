import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, userEvent, waitFor, within } from 'storybook/test';
import {
  admin,
  answerAs,
  cityA,
  expectBlock,
  expectHelp,
  inPanel,
  longName,
  never,
  person,
  ready,
  repair,
  road,
  WholePanel,
  openCity,
} from './story-kit.tsx';
import {
  cityUnits,
  east,
  fakeThresholds,
  north,
  open,
  south,
  unitOf,
} from './thresholds-story-kit.tsx';
import { ThresholdsPage } from './thresholds.tsx';

const PAGE = `/cities/${cityA.id}/overdue-thresholds`;
const LOOK = { header: true, forced: true, windows: [[320, 800]], axeAt: [320, 1024] };
const WALK = [
  [360, 800],
  [1024, 768],
];

/** stage2-overdue-threshold ANL-04: the page and its dialog. */
const meta: Meta<typeof ThresholdsPage> = {
  title: 'Admin/Overdue thresholds',
  component: ThresholdsPage,
  decorators: [inPanel],
  parameters: { path: PAGE, help: 'overdue-thresholds', ...LOOK },
  afterEach: expectHelp,
  args: { person, cityId: cityA.id, cities: ready([openCity]), api: fakeThresholds() },
};
export default meta;
type Story = StoryObj<typeof ThresholdsPage>;

/** AC-08: every unit with its threshold, in the order of the departments and of the names. */
export const Shown: Story = {
  parameters: { focusAt: WALK },
  play: async (context) => {
    const { t, canvas, locale, button, row, heading, title } = open(context);
    await button(road, north);
    await expect(heading()).toHaveTextContent(title);
    await expect(canvas.getByText(t('admin.thresholds.note'))).toBeVisible();
    const cards = canvas.getAllByRole('article');
    await expect(cards.map((card) => card.getAttribute('aria-labelledby'))).not.toContain(null);
    await expect(cards).toHaveLength(2);
    await expect(cards[0]).toHaveAccessibleName(road.name[locale]);
    await expect(cards[1]).toHaveAccessibleName(repair.name[locale]);
    const order = locale === 'uk' ? [south, north, east] : [north, south, east];
    for (const card of cards) {
      await expectBlock(card);
      const names = within(card).getAllByRole('heading', { level: 3 });
      await expect(names.map(({ textContent }) => textContent)).toEqual(
        order.map(({ name }) => name[locale]),
      );
    }
    const change = t('admin.routes.change');
    for (const [department, district, percent] of [
      [road, south, 1],
      [road, north, 20],
      [road, east, 99],
      [repair, south, 35],
    ] as const) {
      const mark = district.active ? '' : t('admin.routes.hidden');
      const value = t('admin.thresholds.value', { percent });
      await expect(await row(department, district)).toBe(
        `${district.name[locale]}${value}${mark}${change}`,
      );
    }
    await expect(canvas.getAllByText(t('admin.routes.hidden'))).toHaveLength(2);
    const links = within(canvas.getByRole('navigation', { name: cityA.name[locale] }));
    const tabs = links.getAllByRole('link');
    await expect(tabs).toHaveLength(6);
    await expect(tabs[5]).toHaveTextContent(t('admin.thresholds.link'));
    await expect(tabs[5]).toHaveAttribute('href', PAGE);
    await expect(tabs[5]).toHaveAttribute('aria-current', 'page');
  },
};

/** AC-09: what is wrong is said at the field and not sent. */
export const Change: Story = {
  args: { api: fakeThresholds() },
  play: async (context) => {
    const { t, of, button, dialog, field, type, save, shows, finished } = open(context);
    const { changeThreshold } = context.args.api;
    await userEvent.click(await button(road, north));
    await expect((await dialog()).getByRole('heading')).toHaveTextContent(
      t('admin.thresholds.dialogTitle', of(road, north)),
    );
    await expect(await field()).toHaveValue('20');
    await expect(await field()).toHaveAttribute('inputmode', 'numeric');
    await expect(await field()).toHaveAccessibleDescription(t('admin.thresholds.range'));
    for (const text of ['', '0', '100', '19.9', '19,9', 'abc']) {
      await type(text);
      await save();
      const wrong = t(text === '' ? 'fieldError.REQUIRED' : 'admin.thresholds.wrong');
      await waitFor(async () =>
        expect((await field()).getAttribute('aria-invalid'), text).toBe('true'),
      );
      await waitFor(async () => expect((await dialog()).getByText(wrong)).toBeVisible());
      await expect(await field()).toHaveAccessibleDescription(new RegExp(wrong));
      await expect(await field()).toHaveFocus();
      await expect(await field()).toHaveValue(text);
    }
    await expect(changeThreshold).not.toHaveBeenCalled();
    await type(' 35 ');
    await save();
    await finished(t('admin.thresholds.saved', of(road, north)));
    await expect(changeThreshold).toHaveBeenCalledTimes(1);
    await expect(changeThreshold).toHaveBeenCalledWith(unitOf(road, north).id, {
      ...{ seenPercent: 20, percent: 35 },
    });
    await shows(road, north, 35);
    await shows(repair, north, 20);
  },
};

/** AC-09: neither "Cancel" nor Escape ends what is being saved. */
export const Saving: Story = {
  args: { api: fakeThresholds(cityUnits, { changeThreshold: never }) },
  play: async (context) => {
    const { canvas, button, dialog, type, save, saveButton, cancel } = open(context);
    await userEvent.click(await button(road, north));
    await type('35');
    await save();
    await waitFor(async () => expect(await saveButton()).toHaveAttribute('aria-busy', 'true'));
    await cancel();
    await fireEvent(await canvas.findByRole('dialog'), new Event('cancel', { cancelable: true }));
    await dialog();
  },
};

/** AC-09: an unchanged value is saved as any other, and "Cancel" and Escape change nothing. */
export const UnchangedAndCancel: Story = {
  args: { api: fakeThresholds() },
  play: async (context) => {
    const { t, canvas, of, button, type, save, cancel, noDialog, shows, finished } = open(context);
    const { changeThreshold } = context.args.api;
    await userEvent.click(await button(road, north));
    await save();
    await finished(t('admin.thresholds.saved', of(road, north)));
    await expect(changeThreshold).toHaveBeenCalledWith(unitOf(road, north).id, {
      ...{ seenPercent: 20, percent: 20 },
    });
    // The browser asks with this event when a person presses Escape, not when a script does.
    const escape = async () => {
      await fireEvent(await canvas.findByRole('dialog'), new Event('cancel'));
    };
    for (const leave of [cancel, escape]) {
      const opener = await button(road, north);
      await userEvent.click(opener);
      await type('50');
      await leave();
      await noDialog();
      await waitFor(() => expect(opener).toHaveFocus());
    }
    await expect(changeThreshold).toHaveBeenCalledTimes(1);
    await shows(road, north, 20);
  },
};

/** AC-09, R-3: what was seen is the value of the opening, whatever the page reads meanwhile. */
export const ChangedBehindDialog: Story = {
  render: (args) => {
    const fake = fakeThresholds();
    let reads = 0;
    const listUnits: typeof fake.listUnits = Object.assign(
      (...parameters: Parameters<typeof fake.listUnits>) => {
        if ((reads += 1) === 2) fake.store(unitOf(road, north).id, 30);
        return fake.listUnits(...parameters);
      },
      fake.listUnits,
    );
    const changeThreshold: typeof args.api.changeThreshold = async (id, change) => {
      await args.api.changeThreshold(id, change);
      return fake.changeThreshold(id, change);
    };
    return <ThresholdsPage {...args} api={{ ...fake, listUnits, changeThreshold }} />;
  },
  args: { api: fakeThresholds() },
  play: async (context) => {
    const { t, canvas, button, field, type, save, shows, finished } = open(context);
    const { changeThreshold } = context.args.api;
    await userEvent.click(await button(road, north));
    // The page behind the dialog shows the new value.
    const later = t('admin.thresholds.value', { percent: 30 });
    await waitFor(() => expect(canvas.getAllByText(later)).toHaveLength(1));
    await expect(await field()).toHaveValue('20');
    await type('35');
    await save();
    await expect(changeThreshold).toHaveBeenCalledWith(unitOf(road, north).id, {
      ...{ seenPercent: 20, percent: 35 },
    });
    await finished(t('admin.thresholds.changed'));
    await shows(road, north, 30);
  },
};

const longRoad = { ...road, name: longName };
const longPlaces = [north, east].map((district) => ({ ...district, name: longName }));
const long = fakeThresholds(
  longPlaces.map((district) => unitOf(longRoad, district, 99)),
  { listDepartments: () => Promise.resolve([longRoad]) },
);
/** AC-NFR-01 */
export const LongNames: Story = { args: { api: long } };
export const LongNamesDialog: Story = {
  args: { api: long },
  parameters: { window: true, focusAt: WALK },
  play: async (context) => {
    const { t, canvas, field, type, save } = open(context);
    const [first] = await canvas.findAllByRole('button', {
      name: new RegExp(`^${t('admin.routes.change')}: `),
    });
    await userEvent.click(first!);
    await type('100');
    await save();
    await waitFor(async () => expect(await field()).toHaveAttribute('aria-invalid', 'true'));
  },
};

/** AC-NFR-01: a change without a mouse. */
export const Keyboard: Story = {
  parameters: { focusAt: WALK },
  args: { api: fakeThresholds() },
  play: async (context) => {
    const { t, of, canvas, button, field, shows, finished } = open(context);
    const { locale } = open(context);
    await button(road, north);
    canvas.getAllByRole('link', { name: t('admin.thresholds.link') })[0]!.focus();
    // The first row comes after the tabs, in the order of what is seen.
    await userEvent.tab();
    const first = locale === 'uk' ? south : north;
    await expect(await button(road, first)).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await waitFor(async () => expect(await field()).toBeVisible());
    (await field()).focus();
    await userEvent.keyboard('{Control>}a{/Control}');
    await userEvent.clear(await field());
    await userEvent.keyboard('42{Enter}');
    await finished(t('admin.thresholds.saved', of(road, first)));
    await shows(road, first, 42);
  },
};

/** AC-03 (the page only): staff who are not platform admins. */
export const NoAccess: Story = {
  parameters: { help: 'none' },
  render: () => <WholePanel />,
  beforeEach: () => answerAs({ ...admin, role: 'PORTAL_ADMIN' }),
  play: async (context) => {
    const { t, canvas } = open(context);
    await canvas.findByRole('heading', { level: 1, name: t('admin.noAccessTitle') });
    await expect(canvas.queryByRole('link', { name: t('admin.thresholds.link') })).toBeNull();
  },
};
