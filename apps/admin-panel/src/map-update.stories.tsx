import type { CityMapUpdate, MapUpdate } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, userEvent, waitFor, within } from 'storybook/test';
import { elsewhere, fakeMap, mapOf, open, report, upToDate } from './map-update-story-kit.tsx';
import { MapUpdatePage } from './map-update.tsx';
import { adminCityA, expectHelp, failsWith, inPanel, never, person, SIZES } from './story-kit.tsx';

/** stage3-map-prepare AC-10 AC-NFR-02 ADM-01. Publishing is in `map-publish.stories.tsx`. */
const meta: Meta<typeof MapUpdatePage> = {
  title: 'Admin/Map update',
  component: MapUpdatePage,
  decorators: [inPanel],
  parameters: { help: 'map-update', header: true, forced: true, windows: SIZES },
  afterEach: expectHelp,
  // A story that waits for a reading says so itself.
  args: { person, cityId: adminCityA.id, api: fakeMap(), everyMs: 3_600_000 },
};
export default meta;
type Story = StoryObj<typeof MapUpdatePage>;
type Page = ReturnType<typeof open>;

const DATES = {
  uk: { published: '15 листопада 2026 р.', started: '1 січня 2027 р. о 01:30' },
  en: { published: '15 November 2026', started: '1 January 2027 at 01:30' },
} as const;

/** One state of the update: its text, and exactly its buttons. */
const shows = (
  state: CityMapUpdate,
  text: (page: Page) => string | undefined,
  buttons: readonly ('start' | 'cancel' | 'publish')[],
  more?: (page: Page) => Promise<void>,
): Story => ({
  args: { api: fakeMap(state) },
  play: async (context) => {
    const page = open(context);
    const { t, canvas, locale } = page;
    await page.title();
    await expect(await canvas.findByText(t('admin.mapUpdate.intro'))).toBeVisible();
    const wanted = text(page);
    if (wanted) await page.announced(wanted);
    const { update } = state;
    if (update?.state === 'READY' && !update.report?.upToDate) await page.counted();
    await page.buttons(...buttons);
    const date = DATES[locale].published;
    await expect(canvas.getByText(t('admin.mapUpdate.published', { date }))).toBeVisible();
    const time = DATES[locale].started;
    const [mine, others] = (['startedByMe', 'startedByOther'] as const).map((key) =>
      canvas.queryByText(t(`admin.mapUpdate.${key}`, { time })),
    );
    await expect(Boolean(mine)).toBe(state.update?.startedByMe === true);
    await expect(Boolean(others)).toBe(state.update?.startedByMe === false);
    const isReport = state.update?.report !== undefined;
    await expect(canvas.queryAllByRole('table')).toHaveLength(isReport ? 2 : 0);
    await expect(canvas.queryByText(/from the panel yet|з панелі поки не можна/)).toBeNull();
    const confirmed = (['confirmedByMe', 'confirmedByOther'] as const).map(
      (key) => canvas.queryByText(t(`admin.mapUpdate.${key}`)) !== null,
    );
    const isMine = update?.confirmedByMe;
    await expect(confirmed).toEqual([isMine === true, isMine === false]);
    await more?.(page);
  },
});
const ofState = (state: MapUpdate['state']) => (page: Page) =>
  page.t(`admin.mapUpdate.state.${state as 'QUEUED'}`);

export const NoSource = shows(
  mapOf(undefined, { hasSource: false }),
  ({ t }) => t('admin.mapUpdate.noSource'),
  [],
);
export const NoUpdate = shows(mapOf(), () => undefined, ['start']);
const otherCity = ({ t, locale }: Page) =>
  t('admin.mapUpdate.otherCity', { city: elsewhere.name[locale] });
export const OtherCityRuns = shows(
  mapOf(undefined, { runningElsewhere: elsewhere }),
  otherCity,
  [],
);
/** Its own report stays, and can still be cancelled. */
export const OtherCityRunsWithReport = shows(
  mapOf({ state: 'READY', report }, { runningElsewhere: elsewhere }),
  otherCity,
  ['cancel'],
  async (page) => void (await page.announced(ofState('READY')(page))),
);
/** An update that has ended offers no new one meanwhile. */
export const OtherCityRunsAfterCancel = shows(
  mapOf({ state: 'CANCELLED' }, { runningElsewhere: elsewhere }),
  otherCity,
  [],
  async (page) => void (await page.announced(ofState('CANCELLED')(page))),
);
export const Queued = shows(mapOf({}), ofState('QUEUED'), ['cancel']);
export const Silent = shows(
  mapOf({}, { processAnswers: false }),
  ({ t }) => t('admin.mapUpdate.silent'),
  ['cancel'],
);
export const Preparing = shows(
  mapOf({ state: 'PREPARING', startedByMe: false }),
  ofState('PREPARING'),
  ['cancel'],
);
export const OtherImport = shows(
  mapOf({ state: 'PREPARING', waitingForImport: true }),
  ({ t }) => t('admin.mapUpdate.otherImport'),
  ['cancel'],
);
/** AC-10: what publishing means for the work, and only then the button. */
export const Ready = shows(
  mapOf({ state: 'READY', report }),
  ofState('READY'),
  ['publish', 'cancel'],
  async ({ t, canvas, locale }) => {
    const words = {
      uk: { old: 'Старий район', added: 'Північний район' },
      en: { old: 'Old District', added: 'North District' },
    }[locale];
    const disappearing = { district: words.old, count: 3 };
    for (const text of [
      ...[t('admin.mapUpdate.effects.title')],
      t('admin.mapUpdate.effects.disappearing', disappearing),
      t('admin.mapUpdate.newDistricts', { districts: words.added }),
    ]) {
      await expect(canvas.getByText(text)).toBeVisible();
    }
    await expect(canvas.queryByText(t('admin.mapUpdate.warnings.title'))).toBeNull();
  },
);
export const UpToDate = shows(
  mapOf({ state: 'READY', report: upToDate }),
  ({ t }) => t('admin.mapUpdate.upToDate'),
  ['start'],
);
export const Cancelled = shows(mapOf({ state: 'CANCELLED' }), ofState('CANCELLED'), ['start']);
export const Expired = shows(mapOf({ state: 'EXPIRED' }), ofState('EXPIRED'), ['start']);
export const OutOfDate = shows(mapOf({ state: 'OUT_OF_DATE' }), ofState('OUT_OF_DATE'), ['start']);

type Code = NonNullable<MapUpdate['failure']>['code'];
const failed = (code: Code) =>
  shows(
    mapOf({ state: 'FAILED', failure: { code } }),
    ({ t }) =>
      t('admin.mapUpdate.state.FAILED', {
        reason: t(`admin.mapUpdate.failure.${code as 'INTERNAL'}`),
      }),
    ['start'],
  );
export const FailedSource = failed('SOURCE_UNAVAILABLE');
export const FailedInvalid = failed('SOURCE_INVALID');
export const FailedTooLarge = failed('SOURCE_TOO_LARGE');
export const FailedNoDistricts = failed('NO_DISTRICTS');
export const FailedTimedOut = failed('TIMED_OUT');
export const FailedInterrupted = failed('INTERRUPTED');
export const FailedInternal = failed('INTERNAL');
export const FailedMapChanged = failed('MAP_CHANGED');
export const FailedPublishUnavailable = failed('PUBLISH_UNAVAILABLE');
export const FailedEmptied = shows(
  mapOf({
    state: 'FAILED',
    failure: {
      code: 'DISTRICT_EMPTIED',
      districts: [
        { uk: 'Східний район', en: 'East District' },
        { uk: 'Західний район', en: 'West District' },
      ],
    },
  }),
  ({ t, locale }) =>
    t('admin.mapUpdate.state.FAILED', {
      reason: t('admin.mapUpdate.failure.DISTRICT_EMPTIED', {
        districts: { uk: 'Східний район, Західний район', en: 'East District, West District' }[
          locale
        ],
      }),
    }),
  ['start'],
);

const disabled = fakeMap(mapOf(undefined, { enabled: false }));
export const Disabled: Story = {
  args: { api: disabled },
  beforeEach: () => void disabled.store(mapOf(undefined, { enabled: false })),
  play: async (context) => {
    const { t, announced, button } = open(context);
    await announced(t('admin.mapUpdate.cityDisabled'));
    await userEvent.click(await button('start'));
    await announced(t('admin.mapUpdate.state.QUEUED'));
    await announced(t('admin.mapUpdate.cityDisabled'));
  },
};
/** Before its first map. */
export const NotPublished: Story = {
  args: { api: fakeMap(mapOf(undefined, { mapPublishedAt: undefined })) },
  play: async (context) => {
    const { t, canvas } = open(context);
    await expect(await canvas.findByText(t('admin.mapUpdate.notPublished'))).toBeVisible();
  },
};

const cellsOf = (row: HTMLElement) =>
  within(row)
    .getAllByRole('cell')
    .map(({ textContent }) => textContent);
/** AC-10: every figure and every mark, as text. */
export const Report: Story = {
  args: { api: fakeMap(mapOf({ state: 'READY', report })) },
  play: async (context) => {
    const { t, canvas, locale, table } = open(context);
    const number = (value: number) => new Intl.NumberFormat(locale).format(value);
    const headersOf = (element: HTMLElement) =>
      within(element)
        .getAllByRole('columnheader')
        .map(({ textContent }) => textContent);
    const objects = await table('objects');
    const types = (['BUILDING', 'STREET_SEGMENT', 'AREA'] as const).map((type) =>
      t(`admin.mapUpdate.types.${type}`),
    );
    await expect(headersOf(objects)).toEqual(
      (
        ['type', 'now', 'added', 'changed', 'hidden', 'returned', 'after', 'keptAsEdited'] as const
      ).map((name) => t(`admin.mapUpdate.objects.${name}`)),
    );
    const rows = within(objects).getAllByRole('row').slice(1);
    await expect(rows.map((row) => within(row).getByRole('rowheader').textContent)).toEqual(types);
    await expect(cellsOf(rows[0]!)).toEqual([12_345, 21, 32, 43, 54, 12_377, 6].map(number));

    const districts = await table('districts');
    await expect(headersOf(districts)).toEqual([
      ...[t('admin.mapUpdate.districts.district'), t('admin.mapUpdate.districts.changes')],
      ...types,
    ]);
    const words = {
      uk: {
        names: ['Західний район', 'Східний район / Eastern District', 'Північний район'],
        rest: ['Південний район', 'Старий район'],
        marks: [
          ...['Без змін', 'Перейменований (було: Східний район / East District)Межа змінилася'],
          ...['Новий', 'Повертається', 'Зникає'],
        ],
        old: '45, сховано: 40',
        date: 'Дані OpenStreetMap станом на 31 грудня 2026 р.',
      },
      en: {
        names: ['West District', 'Східний район / Eastern District', 'North District'],
        rest: ['South District', 'Old District'],
        marks: [
          ...['No change', 'Renamed (was: Східний район / East District)Boundary changed'],
          ...['New', 'Returns', 'Disappears'],
        ],
        old: '45, hidden: 40',
        date: 'OpenStreetMap data as of 31 December 2026',
      },
    }[locale];
    const entries = within(districts).getAllByRole('row').slice(1);
    await expect(entries.map((row) => within(row).getByRole('rowheader').textContent)).toEqual([
      ...words.names,
      ...words.rest,
    ]);
    await expect(entries.map((row) => cellsOf(row)[0])).toEqual(words.marks);
    await expect(cellsOf(entries[4]!)[1]).toBe(words.old);
    for (const text of [
      ...[words.date, t('admin.mapUpdate.moved', { count: 3 })],
      t('admin.mapUpdate.editedDistricts', { count: 2 }),
    ]) {
      await expect(canvas.getByText(text)).toBeVisible();
    }
    const quality = [
      ['buildingsWithoutAddress', 1_234],
      ['objectsOutsideDistricts', 5],
      ['overlappingBuildings', 6],
      ['overlappingDistricts', 7],
      ['distantLabels', 8],
    ] as const;
    for (const [name, value] of quality) {
      const term = canvas.getByText(t(`admin.mapUpdate.quality.${name}`));
      // Exactly, with the space that does not break.
      await expect(term.nextElementSibling?.textContent).toBe(number(value));
    }
  },
};
/** The same facts as cards, without sideways scrolling. */
export const ReportOnPhone: Story = {
  args: { api: fakeMap(mapOf({ state: 'READY', report: { ...report, dataDate: undefined } })) },
  parameters: { windowSize: { width: 360, height: 800 } },
  play: async (context) => {
    const { t, canvas } = open(context);
    const list = await canvas.findByRole('list', { name: t('admin.mapUpdate.objects.title') });
    await expect(within(list).getAllByRole('heading', { level: 3 })).toHaveLength(3);
    await expect(within(list).getAllByText(t('admin.mapUpdate.objects.keptAsEdited'))).toHaveLength(
      3,
    );
    await expect(canvas.queryByRole('table')).toBeNull();
    await expect(canvas.getByText(t('admin.mapUpdate.dataDateUnknown'))).toBeVisible();
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  },
};

const started = fakeMap();
export const Start: Story = {
  args: { api: started },
  beforeEach: () => void started.store(mapOf()),
  play: async (context) => {
    const { t, title, announced, button, buttons } = open(context);
    started.startMapUpdate.mockClear();
    (await button('start')).focus();
    await userEvent.keyboard('{Enter}');
    await announced(t('admin.mapUpdate.state.QUEUED'));
    await buttons('cancel');
    // The button that was used is gone.
    await waitFor(async () => expect(await title()).toHaveFocus());
    await expect(started.startMapUpdate.mock.calls).toEqual([[adminCityA.id]]);
  },
};
const cancelled = fakeMap(mapOf({ state: 'READY', report }));
export const CancelByKeyboard: Story = {
  args: { api: cancelled },
  beforeEach: () => void cancelled.store(mapOf({ state: 'READY', report })),
  play: async (context) => {
    const { t, city, title, announced, button, buttons, dialog, inDialog, closed } = open(context);
    cancelled.cancelMapUpdate.mockClear();
    (await button('cancel')).focus();
    await userEvent.keyboard('{Enter}');
    const asked = await dialog();
    await expect(asked.getByText(t('admin.mapUpdate.cancelText', { city }))).toBeVisible();
    await expect(
      asked.getByRole('heading', { name: t('admin.mapUpdate.cancelTitle') }),
    ).toBeVisible();
    await expect(cancelled.cancelMapUpdate).not.toHaveBeenCalled();
    (await inDialog('admin.mapUpdate.cancel')).focus();
    await userEvent.keyboard('{Enter}');
    await closed();
    await announced(t('admin.mapUpdate.state.CANCELLED'));
    await buttons('start');
    await waitFor(async () => expect(await title()).toHaveFocus());
    await expect(cancelled.cancelMapUpdate.mock.calls).toEqual([[adminCityA.id, 'update-1']]);
  },
};
const kept = fakeMap(mapOf({ state: 'READY', report }));
export const DialogDismissed: Story = {
  args: { api: kept },
  play: async (context) => {
    const { button, openDialog, inDialog, closed, canvas } = open(context);
    await openDialog();
    await userEvent.click(await inDialog('common.cancel'));
    await closed();
    await expect(await button('cancel')).toHaveFocus();
    await openDialog();
    // What the browser does when Escape is pressed.
    void fireEvent(canvas.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    await closed();
    await expect(await button('cancel')).toHaveFocus();
    await expect(kept.cancelMapUpdate).not.toHaveBeenCalled();
  },
};

const refused = fakeMap(mapOf(), { startMapUpdate: failsWith(409, 'CONFLICT') });
/** Another admin was faster, so the page shows that update. */
export const StartRefused: Story = {
  args: { api: refused },
  beforeEach: () => void refused.store(mapOf()),
  play: async (context) => {
    const { t, title, announced, button, buttons } = open(context);
    const start = await button('start');
    refused.store(mapOf({ state: 'PREPARING', startedByMe: false }));
    await userEvent.click(start);
    await announced(t('admin.mapUpdate.startRefused'));
    await announced(t('admin.mapUpdate.state.PREPARING'));
    await buttons('cancel');
    await waitFor(async () => expect(await title()).toHaveFocus());
  },
};
const cancelRefused = (status: number, code: 'CONFLICT' | 'NOT_FOUND'): Story => {
  const api = fakeMap(mapOf({}), { cancelMapUpdate: failsWith(status, code) });
  return {
    args: { api },
    beforeEach: () => void api.store(mapOf({})),
    play: async (context) => {
      const { t, title, announced, buttons, openDialog, inDialog, closed } = open(context);
      await openDialog();
      api.store(mapOf({ state: 'FAILED', failure: { code: 'TIMED_OUT' } }));
      await userEvent.click(await inDialog('admin.mapUpdate.cancel'));
      await closed();
      await announced(t('admin.mapUpdate.cancelRefused'));
      const reason = t('admin.mapUpdate.failure.TIMED_OUT');
      await announced(t('admin.mapUpdate.state.FAILED', { reason }));
      await buttons('start');
      await waitFor(async () => expect(await title()).toHaveFocus());
    },
  };
};
export const CancelRefused409 = cancelRefused(409, 'CONFLICT');
export const CancelGone404 = cancelRefused(404, 'NOT_FOUND');

const busy = failsWith(503, 'SERVICE_UNAVAILABLE');
export const Unavailable503: Story = {
  args: { api: fakeMap(mapOf(), { startMapUpdate: busy }) },
  play: async (context) => {
    const { t, announced, button } = open(context);
    await userEvent.click(await button('start'));
    await announced(t('problem.temporary'));
    await expect(await button('start')).toHaveFocus();
  },
};
export const CancelUnavailable503: Story = {
  args: { api: fakeMap(mapOf({}), { cancelMapUpdate: busy }) },
  play: async (context) => {
    const { t, openDialog, inDialog, dialog } = open(context);
    await openDialog();
    await userEvent.click(await inDialog('admin.mapUpdate.cancel'));
    // The question stays open, with what was wrong.
    await expect(await (await dialog()).findByText(t('problem.temporary'))).toBeVisible();
  },
};

const down = { isDown: true };
export const ReadFails: Story = {
  args: {
    api: fakeMap(mapOf(), {
      getMapUpdate: () => (down.isDown ? busy() : Promise.resolve(mapOf())),
    }),
  },
  beforeEach: () => {
    down.isDown = true;
  },
  play: async (context) => {
    const { t, canvas, main, button } = open(context);
    const retry = await canvas.findByRole('button', { name: t('state.retry') });
    await expect(canvas.getByRole('alert')).toHaveTextContent(t('problem.temporary'));
    await expect(main().getAllByRole('button')).toEqual([retry]);
    down.isDown = false;
    await userEvent.click(retry);
    await expect(await button('start')).toBeVisible();
  },
};
export const Loading: Story = {
  args: { api: fakeMap(mapOf(), { getMapUpdate: never }) },
  play: async (context) => {
    const { t, canvas, main } = open(context);
    await expect(await canvas.findByText(t('common.loading'))).toBeVisible();
    await expect(main().queryByRole('button')).toBeNull();
  },
};
export const UnknownCity: Story = {
  args: { cityId: '99999999-9999-4999-8999-999999999999' },
  parameters: { help: 'header' },
  play: async (context) => {
    const { t, canvas } = open(context);
    await canvas.findByRole('heading', { level: 1, name: t('admin.unknownCity') });
    await expect(canvas.getByRole('link', { name: t('admin.allCities') })).toBeVisible();
  },
};

const EVERY_MS = 40;
const runs = fakeMap(mapOf({}));
/** AC-10 AC-NFR-02: a change is announced, and the focus stays where it is. Then it stops. */
export const Polls: Story = {
  args: { api: runs, everyMs: EVERY_MS },
  beforeEach: () => void runs.store(mapOf({})),
  play: async (context) => {
    const { t, canvas, announced, buttons } = open(context);
    const place = await announced(t('admin.mapUpdate.state.QUEUED'));
    const link = canvas.getByRole('link', { name: t('admin.allCities') });
    link.focus();
    runs.store(mapOf({ state: 'PREPARING' }));
    // The same place, so a screen reader reads the new text.
    await expect(await announced(t('admin.mapUpdate.state.PREPARING'))).toBe(place);
    await expect(link).toHaveFocus();
    runs.store(mapOf({ state: 'READY', report }));
    await announced(t('admin.mapUpdate.state.READY'));
    await buttons('publish', 'cancel');
    await expect(link).toHaveFocus();
    const readings = runs.getMapUpdate.mock.calls.length;
    await expect(readings).toBeGreaterThanOrEqual(3);
    await new Promise((resolve) => setTimeout(resolve, EVERY_MS * 8));
    await expect(runs.getMapUpdate).toHaveBeenCalledTimes(readings);
  },
};
const gone = fakeMap(mapOf({}));
/** The button that has the focus disappears by itself: the update has failed. */
export const ButtonGoes: Story = {
  args: { api: gone, everyMs: EVERY_MS },
  beforeEach: () => void gone.store(mapOf({})),
  play: async (context) => {
    const { title, button, buttons } = open(context);
    (await button('cancel')).focus();
    gone.store(mapOf({ state: 'FAILED', failure: { code: 'INTERRUPTED' } }));
    await waitFor(async () => expect(await title()).toHaveFocus());
    await buttons('start');
  },
};
const idle = fakeMap(mapOf({ state: 'READY', report }));
export const DoesNotPoll: Story = {
  args: { api: idle, everyMs: EVERY_MS },
  beforeEach: () => void idle.getMapUpdate.mockClear(),
  play: async (context) => {
    await open(context).buttons('publish', 'cancel');
    const readings = idle.getMapUpdate.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, EVERY_MS * 8));
    await expect(idle.getMapUpdate).toHaveBeenCalledTimes(readings);
  },
};
