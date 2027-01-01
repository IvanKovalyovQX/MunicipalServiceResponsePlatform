import type { AdminCity } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { fakeCities, newTown, open } from './cities-story-kit.tsx';
import { CitiesPage, type CitiesApi } from './cities.tsx';
import {
  accountOf,
  categoryWith,
  exampleRouting,
  exampleStaff,
  ruleTo,
} from './readiness-example.ts';
import {
  adminCityA,
  expectHelp,
  failsWith,
  fairTown,
  inPanel,
  longName,
  never,
  person,
  SIZES,
} from './story-kit.tsx';

/** stage3-new-city-counts ADM-01: what the dialog says before a city is opened for the first time. */
const meta: Meta<typeof CitiesPage> = {
  title: 'Admin/Cities/Readiness',
  component: CitiesPage,
  decorators: [inPanel],
  parameters: { help: 'header', header: true, forced: true, windows: SIZES },
  afterEach: expectHelp,
  args: { person, api: fakeCities() },
};
export default meta;
type Story = StoryObj<typeof CitiesPage>;
type Context = Parameters<NonNullable<Story['play']>>[0];

const W: AdminCity = {
  ...{ ...newTown, id: '55555555-5555-4555-8555-555555555555', hasMap: true },
  name: { uk: 'Відмальоване', en: 'Drawn Town' },
};
/** As the specification approved them. */
const TEXTS = {
  uk: {
    checking: 'Перевіряємо готовність міста…',
    missing: (number: number) => `Відсутні маршрути: ${number}`,
    units: (number: number, total: number) => `Підрозділи без виконавців: ${number} з ${total}`,
    categories: (number: number, total: number) => `Вимкнені категорії: ${number} з ${total}`,
    noCategory: 'Жодна категорія не ввімкнена: мешканці не зможуть надсилати звернення.',
    unitsUnknown: 'Підрозділи без виконавців: не вдалося перевірити',
    unknown:
      'Не вдалося перевірити маршрути, виконавців і категорії. Місто все одно можна відкрити.',
  },
  en: {
    checking: 'Checking what is ready…',
    missing: (number: number) => `Missing routes: ${number}`,
    units: (number: number, total: number) => `Units without executors: ${number} of ${total}`,
    categories: (number: number, total: number) => `Disabled categories: ${number} of ${total}`,
    noCategory: 'No category is enabled: residents cannot send complaints.',
    unitsUnknown: 'Units without executors: could not be checked',
    unknown:
      'Routes, executors and categories could not be checked. The city can be opened all the same.',
  },
} as const;
type Say = (typeof TEXTS)['uk' | 'en'];
const example = (say: Say) => [say.missing(1), say.units(1, 2), say.categories(1, 3)];
const unitsUnknown = (say: Say) => [say.missing(1), say.unitsUnknown, say.categories(1, 3)];

const routing = (answer: CitiesApi['listRouting']) => ({ listRouting: fn(answer) });
const staff = (answer: CitiesApi['listStaffAccounts']) => ({ listStaffAccounts: fn(answer) });
const serverWith = (over: Partial<CitiesApi> = {}, city = W) =>
  fakeCities([adminCityA, fairTown, city], over);
const disabled = exampleRouting.map((category) => ({ ...category, enabled: false }));

/** An answer that comes when the story says so. */
function held<T>(rows: T[]) {
  let release: () => void = () => undefined;
  const answer = (): Promise<T[]> =>
    new Promise((resolve) => {
      release = () => resolve(rows);
    });
  return { answer, release: () => release() };
}

/** The page with the dialog of a city that waits for its opening. */
async function opening(context: Context, city = W) {
  const page = open(context);
  const { canvas, button, locale, t } = page;
  await userEvent.click(await button('open', city));
  const dialog = await canvas.findByRole('dialog');
  const status = within(dialog).getByRole('status');
  const say = TEXTS[locale];
  const lines = () => [...status.children].map(({ textContent }) => textContent);
  const shows = (wanted: readonly string[]) => waitFor(() => expect(lines()).toEqual(wanted));
  const heading = within(dialog).getByRole('heading', { level: 3 });
  await expect(heading).toHaveTextContent(t('admin.newCity.ready.heading'));
  return { ...page, dialog, status, say, lines, shows };
}

const heldRouting = held(exampleRouting);
const heldStaff = held(exampleStaff);
/** AC-03: at once, then all lines together. */
export const Checking: Story = {
  args: {
    api: serverWith({ ...routing(heldRouting.answer), ...staff(heldStaff.answer) }),
  },
  play: async (context) => {
    const page = await opening(context);
    const { t, locale, dialog, status, say, lines, shows, dialogButton } = page;
    await expect(lines()).toEqual([say.checking]);
    await expect(dialog).toHaveAccessibleName(t('admin.newCity.openTitle'));
    const text = t('admin.newCity.openText', { city: W.name[locale] });
    await expect(within(dialog).getByText(text)).toBeVisible();
    await expect(await dialogButton('common.cancel')).toBeEnabled();
    await expect(await dialogButton('admin.newCity.openConfirm')).toBeEnabled();
    heldRouting.release();
    // Long enough for a part of the result to appear, if it did.
    await new Promise((resolve) => setTimeout(resolve, 100));
    await expect(lines()).toEqual([say.checking]);
    heldStaff.release();
    await shows(example(say));
    // The same region, so that it is announced.
    await expect(dialog.contains(status)).toBe(true);
    await expect(dialog.textContent).not.toMatch(/Person|@|Road Service|Дорожня служба/);
  },
};
const whole = [ruleTo('H1', 'U1'), ruleTo('H2', 'U2')];
const nothingMissing = serverWith({
  ...routing(() => Promise.resolve([categoryWith('C1', true, whole)])),
  ...staff(() => Promise.resolve([accountOf('both', ['U1', 'U2'])])),
});
export const NothingMissing: Story = {
  args: { api: nothingMissing },
  play: async (context) => {
    const { say, shows } = await opening(context);
    await shows([say.missing(0), say.units(0, 2), say.categories(0, 1)]);
  },
};
/** AC-04 */
export const NoCategory: Story = {
  args: { api: serverWith({ ...routing(() => Promise.resolve(disabled)), ...staff(never) }) },
  play: async (context) => {
    const { say, shows } = await opening(context);
    await shows([say.noCategory]);
  },
};
/** AC-06 */
export const RoutingFails: Story = {
  args: {
    api: serverWith({ ...routing(failsWith(404, 'NOT_FOUND')), ...staff(never) }),
  },
  play: async (context) => {
    const { say, shows, dialog } = await opening(context);
    await shows([say.unknown]);
    await expect(context.args.api.listRouting).toHaveBeenCalledTimes(1);
    await expect(within(dialog).getAllByRole('button')).toHaveLength(2);
    await expect(within(dialog).queryByRole('alert')).toBeNull();
  },
};
export const StaffFails: Story = {
  args: { api: serverWith(staff(failsWith(502, 'UPSTREAM_UNAVAILABLE'))) },
  play: async (context) => {
    const { say, shows, dialog } = await opening(context);
    await shows(unitsUnknown(say));
    await expect(context.args.api.listStaffAccounts).toHaveBeenCalledTimes(1);
    await expect(within(dialog).getAllByRole('button')).toHaveLength(2);
  },
};

/** AC-05: the same request in every state, and nothing of the reading afterwards. */
const opens = (over: Partial<CitiesApi>, wanted: (say: Say) => readonly string[]): Story => ({
  args: { api: serverWith(over) },
  play: async (context) => {
    const { api } = context.args;
    const page = await opening(context);
    const { t, locale, say, shows, press, finished, canvas } = page;
    await shows(wanted(say));
    await press('admin.newCity.openConfirm');
    await finished(t('admin.newCity.opened', { city: W.name[locale] }));
    const { version, name, timezone, defaultLanguage } = W;
    await expect(api.changeCity).toHaveBeenCalledTimes(1);
    await expect(api.changeCity).toHaveBeenCalledWith(W.id, {
      ...{ version, name, timezone, defaultLanguage, enabled: true },
    });
    await expect(api.listRouting).toHaveBeenCalledTimes(1);
    await expect(api.listStaffAccounts).toHaveBeenCalledTimes(1);
    for (const line of [...wanted(say), say.unknown]) {
      await expect(canvas.queryByText(line)).toBeNull();
    }
  },
});
const waiting = { ...routing(never), ...staff(never) };
export const OpenWhileChecking: Story = {
  ...opens(waiting, (say) => [say.checking]),
  play: async (context) => {
    await opens(waiting, (say) => [say.checking]).play?.(context);
    // The readings have ended together with the dialog.
    for (const { signal } of [
      { signal: waiting.listRouting.mock.calls.at(-1)?.[1] },
      { signal: waiting.listStaffAccounts.mock.calls.at(-1)?.[0] },
    ]) {
      await expect(signal?.aborted).toBe(true);
    }
  },
};
export const OpenWithGaps = opens({}, example);
export const OpenWithoutCategory = opens(
  routing(() => Promise.resolve(disabled)),
  (say) => [say.noCategory],
);
export const OpenWithUnitsUnknown = opens(
  staff(failsWith(503, 'SERVICE_UNAVAILABLE')),
  unitsUnknown,
);
export const OpenWithAllUnknown = opens(routing(failsWith(503, 'SERVICE_UNAVAILABLE')), (say) => [
  say.unknown,
]);
/** A refusal that the dialog shows itself. */
export const OpenRefused: Story = {
  args: { api: serverWith({ changeCity: fn(failsWith(503, 'SERVICE_UNAVAILABLE')) }) },
  play: async (context) => {
    const { t, say, shows, press, dialog } = await opening(context);
    await shows(example(say));
    await press('admin.newCity.openConfirm');
    const alert = await within(dialog).findByRole('alert');
    await expect(alert).toHaveTextContent(t('admin.cityEdit.busy'));
    await shows(example(say));
    await expect(context.args.api.listRouting).toHaveBeenCalledTimes(1);
  },
};
/** Only the first opening asks. */
export const OthersReadNothing: Story = {
  args: { api: serverWith() },
  play: async (context) => {
    const { t, locale, button, disabling, press, closed, finished } = open(context);
    const { api } = context.args;
    await userEvent.click(await button('enable', fairTown));
    await finished(t('admin.cityEdit.wasEnabled', { city: fairTown.name[locale] }));
    await userEvent.click(await button('disable', adminCityA));
    await expect((await disabling()).queryByRole('heading', { level: 3 })).toBeNull();
    await press('common.cancel');
    await closed();
    await expect(api.changeCity).toHaveBeenCalledTimes(1);
    await expect(api.listRouting).not.toHaveBeenCalled();
    await expect(api.listStaffAccounts).not.toHaveBeenCalled();
  },
};

/** AC-07: what the server answers now, never what was shown before. */
const second = { routing: held([categoryWith('C1', true, whole)]), staff: held(exampleStaff) };
const reads = { ...routing(never), ...staff(never) };
export const Reopened: Story = {
  args: { api: serverWith(reads) },
  beforeEach: () => {
    reads.listRouting.mockReset().mockResolvedValue(exampleRouting);
    reads.listStaffAccounts.mockReset().mockResolvedValue(exampleStaff);
  },
  play: async (context) => {
    const first = await opening(context);
    await first.shows(example(first.say));
    await first.press('common.cancel');
    await first.closed();

    reads.listRouting.mockImplementation(second.routing.answer);
    reads.listStaffAccounts.mockImplementation(second.staff.answer);
    const again = await opening(context);
    await expect(again.lines()).toEqual([again.say.checking]);
    await again.escape();
    await again.closed();
    await expect(reads.listRouting.mock.calls.at(-1)?.[1]?.aborted).toBe(true);
    await expect(reads.listStaffAccounts.mock.calls.at(-1)?.[0]?.aborted).toBe(true);
    const abandoned = { ...second.routing };

    reads.listRouting.mockResolvedValue(disabled);
    const last = await opening(context);
    abandoned.release();
    await last.shows([last.say.noCategory]);
    await expect(reads.listRouting).toHaveBeenCalledTimes(3);
    await expect(reads.listStaffAccounts).toHaveBeenCalledTimes(3);
  },
};

/** AC-NFR-01: the result takes the focus from nobody, and the buttons stay where they were. */
const focusRouting = held(exampleRouting);
export const FocusStays: Story = {
  args: { api: serverWith(routing(focusRouting.answer)) },
  play: async (context) => {
    const { dialog, dialogButton, say, lines, shows, closed } = await opening(context);
    const title = within(dialog).getByRole('heading', { level: 2 });
    await expect(title).toHaveFocus();
    await userEvent.tab();
    const cancel = await dialogButton('common.cancel');
    await expect(cancel).toHaveFocus();
    await userEvent.tab();
    const confirm = await dialogButton('admin.newCity.openConfirm');
    await expect(confirm).toHaveFocus();
    await expect(lines()).toEqual([say.checking]);
    const before = confirm.getBoundingClientRect().top;
    focusRouting.release();
    await shows(example(say));
    await expect(confirm).toHaveFocus();
    // Where no line is broken.
    if (window.innerWidth >= 1024) {
      await expect(confirm.getBoundingClientRect().top).toBeCloseTo(before, 0);
    }
    await userEvent.keyboard('{Enter}');
    await closed();
  },
};
export const FocusStaysOnTitle: Story = {
  args: { api: serverWith() },
  play: async (context) => {
    const { dialog, say, shows } = await opening(context);
    await shows(example(say));
    await expect(within(dialog).getByRole('heading', { level: 2 })).toHaveFocus();
  },
};

/** The runner looks for sideways scrolling in every window, and axe checks what is shown last. */
const LONG = { ...W, name: longName };
const long = (over: Partial<CitiesApi>, wanted: (say: Say) => readonly string[]): Story => ({
  parameters: { windows: [...SIZES, [1280, 800]] },
  args: { api: serverWith(over, LONG) },
  play: async (context) => {
    const { say, shows, dialogButton } = await opening(context, LONG);
    await shows(wanted(say));
    for (const key of ['common.cancel', 'admin.newCity.openConfirm'] as const) {
      const button = await dialogButton(key);
      button.scrollIntoView();
      await expect(button).toBeVisible();
    }
  },
});
export const LongChecking = long({ ...routing(never), ...staff(never) }, (say) => [say.checking]);
export const LongNumbers = long({}, example);
export const LongNoCategory = long(
  routing(() => Promise.resolve([])),
  (say) => [say.noCategory],
);
export const LongUnitsUnknown = long(staff(failsWith(502, 'UPSTREAM_UNAVAILABLE')), unitsUnknown);
export const LongUnknown = long(routing(failsWith(502, 'UPSTREAM_UNAVAILABLE')), (say) => [
  say.unknown,
]);
