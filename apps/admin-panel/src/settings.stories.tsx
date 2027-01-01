import type { ChangeCitySettings, CitySettings, Locale } from '@msrp/contracts';
import { SETTING_FIELDS, type SettingField } from '@msrp/contracts/city-settings';
import { helpArticle } from '@msrp/ui/help';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, mocked, userEvent, waitFor, within } from 'storybook/test';
import { SettingsPage } from './settings.tsx';
import {
  admin,
  answerAs,
  cityA,
  failsWith,
  fakeSettings,
  initialSettings,
  inPanel,
  openCity,
  never,
  person,
  ready,
  storedForAll,
  texts,
  WholePanel,
  expectBlock,
  expectHelp,
  SIZES,
  unreadable,
} from './story-kit.tsx';

const PAGE = `/cities/${cityA.id}/settings`;
const meta: Meta<typeof SettingsPage> = {
  title: 'Admin/Settings',
  component: SettingsPage,
  decorators: [inPanel],
  parameters: { path: PAGE, help: 'settings', header: true, forced: true },
  afterEach: expectHelp,
  args: { person, cityId: cityA.id, cities: ready([openCity]), api: fakeSettings() },
};
export default meta;
type Story = StoryObj<typeof SettingsPage>;
type Context = Parameters<NonNullable<Story['play']>>[0];

/** The smallest phone of the criteria. The test runner applies it before the story. */
const PHONE = { windowSize: { width: 360, height: 640 } };
async function expectPhone() {
  await expect([window.innerWidth, window.innerHeight]).toEqual([360, 640]);
}
async function expectInWindow(element: HTMLElement) {
  const { top, bottom } = element.getBoundingClientRect();
  await expect(top).toBeGreaterThanOrEqual(0);
  await expect(bottom).toBeLessThanOrEqual(window.innerHeight);
}

const RANGES: Record<SettingField, { min: number; max: number }> = {
  ...{ resolutionHours: { min: 1, max: 365 }, reopenWindowHours: { min: 1, max: 90 } },
  ...{ complaintsPerDay: { min: 1, max: 100 }, maxPhotos: { min: 1, max: 20 } },
  ...{ maxPhotoBytes: { min: 1, max: 50 }, maxVideos: { min: 1, max: 5 } },
  maxVideoBytes: { min: 1, max: 256 },
};

/** The page as an admin meets it, in the language of the story. */
function open({ canvasElement, globals }: Pick<Context, 'canvasElement' | 'globals'>) {
  const t = texts(globals);
  const canvas = within(canvasElement);
  const locale: Locale = globals.locale === 'en' ? 'en' : 'uk';
  const city = cityA.name[locale];
  const field = (name: SettingField) =>
    canvas.findByRole('textbox', { name: t(`admin.settings.${name}`) });
  const range = (name: SettingField) => t('admin.settings.range', RANGES[name]);
  const values = async () => {
    const fields = await Promise.all(SETTING_FIELDS.map(field));
    return fields.map((input) => (input as HTMLInputElement).value);
  };
  const type = async (name: SettingField, text: string) => {
    await userEvent.clear(await field(name));
    if (text) await userEvent.type(await field(name), text);
  };
  const saveButton = () => canvas.findByRole('button', { name: t('admin.save') });
  /** As a person without a mouse does it. */
  const save = async () => {
    (await saveButton()).focus();
    await userEvent.keyboard('{Enter}');
  };
  const heading = () => canvas.getByRole('heading', { level: 1 });
  /** The message is announced and in the window, and the focus at the start of the page. */
  const finished = async (text: string) => {
    const message = await canvas.findByText(text);
    await expect(message.closest('[role=status]')).not.toBeNull();
    await waitFor(() => expect(heading()).toHaveFocus());
    await expectInWindow(message);
    await expectInWindow(heading());
  };
  const retry = () => canvas.findByRole('button', { name: t('state.retry') });
  return {
    ...{ t, canvas, locale, city, field, range, values, type, saveButton, save },
    ...{ heading, finished, retry },
  };
}
const INITIAL = ['14', '7', '10', '5', '10', '1', '100'];

/** AC-02: three groups, each with its sentence, and every field with its unit and range. */
export const Shown: Story = {
  parameters: { windows: SIZES, axeAt: [1024] },
  play: async (context) => {
    const { t, canvas, locale, city, field, range, values, heading, saveButton } = open(context);
    await expect(heading()).toHaveTextContent(t('admin.settings.title', { city }));
    await expect(await values()).toEqual(INITIAL);
    const groups = within(canvas.getByRole('main')).getAllByRole('group');
    const contents = [
      ['times', ['resolutionHours', 'reopenWindowHours']],
      ['complaints', ['complaintsPerDay']],
      ['files', ['maxPhotos', 'maxPhotoBytes', 'maxVideos', 'maxVideoBytes']],
    ] as const;
    await expect(groups).toHaveLength(contents.length);
    for (const [index, [name, fields]] of contents.entries()) {
      const group = groups[index];
      if (!group) throw new Error('No group');
      await expect(group).toHaveAccessibleName(t(`admin.settings.${name}`));
      await expect(group).toHaveAccessibleDescription(t(`admin.settings.${name}Note`));
      await expect(within(group).getByText(t(`admin.settings.${name}Note`))).toBeVisible();
      await expect(within(group).getByRole('heading', { level: 2 })).toBeVisible();
      const labels = within(group).getAllByRole('textbox');
      await expect(labels).toEqual(await Promise.all(fields.map(field)));
    }
    for (const name of SETTING_FIELDS) {
      await expect(await field(name)).toHaveAccessibleDescription(range(name));
      await expect(await field(name)).toHaveAttribute('inputmode', 'numeric');
    }
    const links = within(canvas.getByRole('main')).getAllByRole('link');
    await expect(links.map(({ textContent }) => textContent)).toEqual([
      t('help.link', { title: helpArticle(locale, 'settings').title }),
      ...[t('admin.allCities'), t('admin.departments.categoriesLink')],
      ...[t('admin.departments.link'), t('admin.routes.link'), t('admin.settings.link')],
      ...[t('admin.reasons.link'), t('admin.thresholds.link')],
    ]);
    await expect(links.map((link) => link.getAttribute('aria-current'))).toEqual([
      ...[null, null, null, null, null, 'page', null, null],
    ]);
    // stage1-look-admin AC-04: a block for each group, and "Save" once, below them.
    const blocks = groups.map((group) => group.closest('section')!);
    await expect(new Set(blocks).size).toBe(3);
    for (const block of blocks) await expectBlock(block);
    const last = blocks[2]!.getBoundingClientRect();
    await expect((await saveButton()).getBoundingClientRect().top).toBeGreaterThan(last.bottom);
    for (const name of SETTING_FIELDS)
      await expect((await field(name)).offsetWidth).toBeLessThanOrEqual(192);
    // What is said about a field has the width of the block.
    const [note] = blocks[0]!.querySelectorAll('p');
    await expect(note!.offsetWidth).toBeGreaterThan(Math.min(window.innerWidth, 960) - 100);
  },
};
export const ShownOnPhone: Story = { ...Shown, parameters: PHONE };
/** stage1-look-admin AC-NFR-02: turned with a value half typed. */
const HOURS = '[name="resolutionHours"]';
export const AcrossWidths: Story = {
  parameters: {
    turns: [
      [360, 640],
      [1280, 800],
    ],
    across: [
      {
        ...{ focus: HOURS, from: [1280, 800], to: [360, 640], then: HOURS },
        on: [{ to: [1280, 800], then: HOURS }],
      },
    ],
  },
  play: (context) => open(context).type('resolutionHours', '2'),
};
export const Loading: Story = {
  parameters: { card: false },
  args: { api: fakeSettings(initialSettings, { getSettings: never }) },
};
export const CitiesLoading: Story = { args: { cities: { status: 'loading' } } };
export const CitiesFailed: Story = { args: { cities: unreadable } };

const expectUnknown = async (context: Context) => {
  const { t, canvas, heading } = open(context);
  await waitFor(() => expect(heading()).toHaveTextContent(t('admin.unknownCity')));
  const back = canvas.getByRole('link', { name: t('admin.allCities') });
  await expect(back.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  await expect(canvas.queryByRole('textbox')).toBeNull();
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
  args: { api: fakeSettings(initialSettings, { getSettings: failsWith(404, 'NOT_FOUND') }) },
  play: expectNotReady,
};

/** The server is down while `isDown`. */
function unsteady() {
  const works = fakeSettings();
  const state = { isDown: false };
  const getSettings = fn(() =>
    state.isDown ? failsWith(503, 'SERVICE_UNAVAILABLE')() : works.getSettings(cityA.id),
  );
  return { state, api: { ...works, getSettings } };
}
/** AC-02, AC-NFR-01: "Try again" disappears, so the focus goes to the heading. */
const reading = unsteady();
export const ReadFailed: Story = {
  args: { api: reading.api },
  beforeEach: () => {
    reading.state.isDown = true;
  },
  play: async (context) => {
    const { t, canvas, retry, values, heading } = open(context);
    (await retry()).focus();
    await expect(canvas.getByRole('alert')).toHaveTextContent(t('problem.temporary'));
    await expectHelp(context);
    await expect(canvas.queryByRole('textbox')).toBeNull();
    reading.state.isDown = false;
    await userEvent.keyboard('{Enter}');
    await expect(await values()).toEqual(INITIAL);
    await expect(heading()).toHaveFocus();
  },
};

/** AC-03, AC-NFR-01: days and MB are typed, hours and bytes are sent, and the values read again. */
export const Saved: Story = {
  args: { api: fakeSettings() },
  parameters: PHONE,
  play: async (context) => {
    await expectPhone();
    const { t, canvas, city, field, values, type, save, finished } = open(context);
    const { getSettings, changeSettings } = context.args.api;
    await expect(await values()).toEqual(INITIAL);
    const reads = mocked(getSettings).mock.calls.length;
    const typed = ['365', '90', '100', '20', '50', '5', ' 0256 '];
    for (const [index, name] of SETTING_FIELDS.entries()) await type(name, typed[index] ?? '');
    await save();
    await finished(t('admin.settings.saved', { city }));
    await expect(changeSettings).toHaveBeenCalledTimes(1);
    await expect(changeSettings).toHaveBeenCalledWith(cityA.id, {
      seen: initialSettings,
      wanted: {
        ...{ resolutionHours: 8760, reopenWindowHours: 2160, complaintsPerDay: 100 },
        ...{ maxPhotos: 20, maxPhotoBytes: 52_428_800, maxVideos: 5, maxVideoBytes: 268_435_456 },
      },
    });
    await expect(getSettings).toHaveBeenCalledTimes(reads + 1);
    await expect(await values()).toEqual(['365', '90', '100', '20', '50', '5', '256']);
    // Again without a change, with what was just read.
    await save();
    await waitFor(() => expect(changeSettings).toHaveBeenCalledTimes(2));
    await finished(t('admin.settings.saved', { city }));
    const [, last] = mocked(changeSettings).mock.calls[1] ?? [];
    await expect(last?.wanted).toEqual(last?.seen);
    await expect(last?.seen.resolutionHours).toBe(8760);
    // B-04: the message of an earlier save does not stay beside an error.
    await type('maxPhotos', '99');
    await save();
    await waitFor(async () => expect(await field('maxPhotos')).toBeInvalid());
    await expect(canvas.queryByText(t('admin.settings.saved', { city }))).toBeNull();
    await expect(changeSettings).toHaveBeenCalledTimes(2);
  },
};
export const Saving: Story = {
  args: { api: fakeSettings(initialSettings, { changeSettings: fn(never) }) },
  play: async (context) => {
    const { save, saveButton } = open(context);
    await save();
    await waitFor(async () => expect(await saveButton()).toHaveAttribute('aria-busy', 'true'));
    await save();
    await userEvent.click(await saveButton());
    await expect(context.args.api.changeSettings).toHaveBeenCalledTimes(1);
  },
};

/** AC-02, D-12: values that somebody else stored stay as they are. */
const ODD: CitySettings = {
  ...{ ...initialSettings, resolutionHours: 36, maxPhotoBytes: 1_500_000, complaintsPerDay: 500 },
};
export const OddValues: Story = {
  args: { api: fakeSettings(ODD) },
  play: async (context) => {
    const { t, city, field, range, values, type, save, finished } = open(context);
    await expect(await values()).toEqual(['', '7', '500', '5', '', '1', '100']);
    await expect(await field('resolutionHours')).toHaveAccessibleDescription(
      `${range('resolutionHours')} ${t('admin.settings.oddDays', { hours: 36 })}`,
    );
    await expect(await field('maxPhotoBytes')).toHaveAccessibleDescription(
      `${range('maxPhotoBytes')} ${t('admin.settings.oddSize', { bytes: 1_500_000 })}`,
    );
    await type('reopenWindowHours', '10');
    await save();
    await finished(t('admin.settings.saved', { city }));
    await expect(context.args.api.changeSettings).toHaveBeenCalledTimes(1);
    await expect(context.args.api.changeSettings).toHaveBeenCalledWith(cityA.id, {
      ...{ seen: ODD, wanted: { ...ODD, reopenWindowHours: 240 } },
    });
    await expect(await values()).toEqual(['', '10', '500', '5', '', '1', '100']);
  },
};

/** AC-09, D-10: a reading in the background replaces neither what is typed nor what was seen. */
const shared = fakeSettings();
export const ChangedMeanwhile: Story = {
  args: {
    api: {
      ...shared,
      changeSettings: fn((cityId: string, change: ChangeCitySettings) =>
        change.seen.resolutionHours === 720
          ? shared.changeSettings(cityId, change)
          : failsWith(409, 'VERSION_CONFLICT')(),
      ),
    },
  },
  parameters: PHONE,
  beforeEach: () => shared.store(initialSettings),
  play: async (context) => {
    await expectPhone();
    const { t, city, values, type, save, finished } = open(context);
    const { getSettings, changeSettings } = context.args.api;
    await type('complaintsPerDay', '20');
    shared.store({ resolutionHours: 720 });
    const reads = mocked(getSettings).mock.calls.length;
    // The admin comes back to the window.
    window.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => expect(getSettings).toHaveBeenCalledTimes(reads + 1));
    await expect(await mocked(getSettings).mock.results.at(-1)?.value).toMatchObject({
      resolutionHours: 720,
    });
    await expect(await values()).toEqual(['14', '7', '20', '5', '10', '1', '100']);
    await save();
    await finished(t('admin.settings.changed'));
    await expect(changeSettings).toHaveBeenLastCalledWith(cityA.id, {
      ...{ seen: initialSettings, wanted: { ...initialSettings, complaintsPerDay: 20 } },
    });
    await expect(await values()).toEqual(['30', '7', '10', '5', '10', '1', '100']);
    await type('complaintsPerDay', '20');
    await save();
    await finished(t('admin.settings.saved', { city }));
    const now = { ...initialSettings, resolutionHours: 720 };
    await expect(changeSettings).toHaveBeenLastCalledWith(cityA.id, {
      ...{ seen: now, wanted: { ...now, complaintsPerDay: 20 } },
    });
    await expect(await values()).toEqual(['30', '7', '20', '5', '10', '1', '100']);
  },
};

/** AC-04, D-16: found by the page, so nothing is sent. */
export const WrongValues: Story = {
  args: { api: fakeSettings() },
  parameters: PHONE,
  play: async (context) => {
    await expectPhone();
    const { t, field, range, values, type, save } = open(context);
    const { changeSettings } = context.args.api;
    await type('resolutionHours', '366');
    await type('reopenWindowHours', '7,5');
    await type('complaintsPerDay', '');
    await type('maxPhotos', '20');
    await save();
    const wrong = (name: SettingField, text: string) => `${range(name)} ${text}`;
    const outside = (name: SettingField) => t('admin.settings.outOfRange', RANGES[name]);
    await waitFor(async () => expect(await field('resolutionHours')).toHaveFocus());
    await expectInWindow(await field('resolutionHours'));
    for (const name of ['resolutionHours', 'reopenWindowHours'] as const) {
      await expect(await field(name)).toBeInvalid();
      await expect(await field(name)).toHaveAccessibleDescription(wrong(name, outside(name)));
    }
    await expect(await field('complaintsPerDay')).toHaveAccessibleDescription(
      wrong('complaintsPerDay', t('fieldError.REQUIRED')),
    );
    await expect(await field('maxPhotos')).toBeValid();
    await expect(await values()).toEqual(['366', '7,5', '', '20', '10', '1', '100']);
    await expect(changeSettings).not.toHaveBeenCalled();
    // Only the last field is wrong.
    await type('resolutionHours', '30');
    await type('reopenWindowHours', '7');
    await type('complaintsPerDay', '10');
    await type('maxVideoBytes', '257');
    await save();
    await waitFor(async () => expect(await field('maxVideoBytes')).toHaveFocus());
    await expectInWindow(await field('maxVideoBytes'));
    await expect(changeSettings).not.toHaveBeenCalled();
  },
};
/** AC-04: the server is the authority. */
export const RefusedByServer: Story = {
  args: {
    api: fakeSettings(initialSettings, {
      changeSettings: failsWith(400, 'VALIDATION_FAILED', {
        errors: [
          { field: 'wanted.maxPhotos', reason: 'INVALID' },
          { field: 'wanted.maxVideos', reason: 'INVALID' },
        ],
      }),
    }),
  },
  play: async (context) => {
    const { t, canvas, field, range, values, type, save } = open(context);
    await type('maxPhotos', '19');
    await type('maxVideos', '4');
    await save();
    await waitFor(async () => expect(await field('maxPhotos')).toHaveFocus());
    for (const name of ['maxPhotos', 'maxVideos'] as const) {
      await expect(await field(name)).toHaveAccessibleDescription(
        `${range(name)} ${t('admin.settings.outOfRange', RANGES[name])}`,
      );
    }
    await expect(await values()).toEqual(['14', '7', '10', '19', '10', '4', '100']);
    await expect(canvas.queryByRole('alert')).toBeNull();
  },
};

/** AC-NFR-01: everything typed is kept, and the button that was used stays in the window with the message. */
export const NotSaved: Story = {
  args: {
    api: fakeSettings(initialSettings, {
      changeSettings: failsWith(502, 'UPSTREAM_UNAVAILABLE'),
    }),
  },
  parameters: PHONE,
  play: async (context) => {
    await expectPhone();
    const { t, canvas, field, values, type, save, saveButton } = open(context);
    await type('maxPhotos', '6');
    await save();
    const alert = await canvas.findByRole('alert');
    await expect(alert).toHaveTextContent(t('problem.temporary'));
    await expectInWindow(alert);
    await expect(await saveButton()).toHaveFocus();
    await expectInWindow(await saveButton());
    const button = (await saveButton()).getBoundingClientRect();
    await expect(button.top).toBeGreaterThanOrEqual(alert.getBoundingClientRect().bottom);
    await expect(await values()).toEqual(['14', '7', '10', '6', '10', '1', '100']);
    // The message does not cover the fields on the way back.
    for (const name of SETTING_FIELDS.toReversed()) {
      await userEvent.tab({ shift: true });
      await expect(await field(name)).toHaveFocus();
      await expectInWindow(await field(name));
      const { top } = (await field(name)).getBoundingClientRect();
      await expect(top).toBeGreaterThanOrEqual(alert.getBoundingClientRect().bottom);
    }
  },
};
/** AC-NFR-01: the button is gone, because the reading after the save fails. */
const lost = unsteady();
export const SavedAndNotRead: Story = {
  args: {
    api: {
      ...lost.api,
      changeSettings: (_cityId, { wanted }) => {
        lost.state.isDown = true;
        return Promise.resolve(wanted);
      },
    },
  },
  beforeEach: () => {
    lost.state.isDown = false;
  },
  play: async (context) => {
    const { t, canvas, city, save, finished, retry } = open(context);
    await save();
    await finished(t('admin.settings.saved', { city }));
    await expect(await retry()).toBeVisible();
    await expect(canvas.queryByRole('textbox')).toBeNull();
    await finished(t('admin.settings.saved', { city }));
    // B-04: "Try again" does not announce the save once more.
    await userEvent.click(await retry());
    await waitFor(() => expect(canvas.queryByText(t('admin.settings.saved', { city }))).toBeNull());
    await expect(await retry()).toBeVisible();
  },
};
/** AC-NFR-01: a save finds out that the city is no longer published. */
export const CityGone: Story = {
  parameters: { help: 'header' },
  args: {
    api: fakeSettings(initialSettings, { changeSettings: failsWith(404, 'NOT_FOUND') }),
  },
  play: async (context) => {
    const { save, heading } = open(context);
    await save();
    await expectNotReady(context);
    await waitFor(() => expect(heading()).toHaveFocus());
  },
};

/** AC-02: the real addresses, and a new reading each time the page is opened. */
export const Links: Story = {
  parameters: { path: `/cities/${cityA.id}` },
  render: () => <WholePanel />,
  beforeEach: () => answerAs(admin),
  play: async (context) => {
    const { t, canvas, city, values } = open(context);
    const follow = async (link: string, title: string) => {
      await userEvent.click(await canvas.findByRole('link', { name: link }));
      const heading = await canvas.findByRole('heading', { level: 1, name: title });
      await waitFor(() => expect(heading).toHaveFocus());
    };
    await follow(t('admin.settings.link'), t('admin.settings.title', { city }));
    await expect(await values()).toEqual(INITIAL);
    await follow(t('admin.routes.link'), t('admin.routes.title', { city }));
    storedForAll({ ...initialSettings, resolutionHours: 720 });
    await follow(t('admin.settings.link'), t('admin.settings.title', { city }));
    await expect(await values()).toEqual(['30', ...INITIAL.slice(1)]);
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
    await expect(canvas.queryByRole('textbox')).toBeNull();
  },
};
