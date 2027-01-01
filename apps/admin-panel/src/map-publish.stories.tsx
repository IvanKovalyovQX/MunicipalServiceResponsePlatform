import type { CityMapUpdate, MapUpdate } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, userEvent, waitFor, within } from 'storybook/test';
import {
  effects,
  elsewhere,
  fakeMap,
  mapOf,
  open,
  report,
  upToDate,
  warnings,
} from './map-update-story-kit.tsx';
import { MapUpdatePage } from './map-update.tsx';
import { adminCityA, expectHelp, failsWith, inPanel, never, person, SIZES } from './story-kit.tsx';

/** stage3-map-publish AC-06 AC-07 AC-10 AC-NFR-02 ADM-01 ADM-04 */
const meta: Meta<typeof MapUpdatePage> = {
  title: 'Admin/Map publication',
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

const PUBLISHED_AT = '2027-01-01T04:05:00.000Z';
const TIME = { uk: '1 січня 2027 р. о 06:05', en: '1 January 2027 at 06:05' } as const;
const ADDED = { uk: 'Північний район', en: 'North District' } as const;
const ready = (more: Partial<MapUpdate> = {}, over: Partial<CityMapUpdate> = {}) =>
  mapOf({ state: 'READY', report, ...more }, over);
const confirmed = (state: MapUpdate['state'], more: Partial<MapUpdate> = {}) => ({
  ...{ state, report, confirmedByMe: true, ...more },
});
const published = { publishedAt: PUBLISHED_AT, notDrawn: 0 };
const noNews = {
  ...report,
  districts: report.districts.filter(({ marks }) => !marks.includes('NEW')),
};

/** AC-10: a state after the confirmation has its text, who confirmed it, and no wrong button. */
const shows = (
  state: CityMapUpdate,
  text: (page: Page) => string,
  buttons: readonly 'start'[],
  more?: (page: Page) => Promise<void>,
): Story => ({
  args: { api: fakeMap(state) },
  play: async (context) => {
    const page = open(context);
    const { t, canvas } = page;
    await page.title();
    await page.announced(text(page));
    await page.buttons(...buttons);
    const by = state.update?.confirmedByMe ? 'confirmedByMe' : 'confirmedByOther';
    await expect(canvas.getByText(t(`admin.mapUpdate.${by}`))).toBeVisible();
    await expect(canvas.getAllByRole('table')).toHaveLength(2);
    await expect(canvas.queryByText(t('admin.mapUpdate.effects.title'))).toBeNull();
    await more?.(page);
  },
});
const ofState = (state: 'CONFIRMED' | 'PUBLISHING') => (page: Page) =>
  page.t(`admin.mapUpdate.state.${state}`);
const wasPublished = ({ t, locale }: Page) =>
  t('admin.mapUpdate.state.PUBLISHED', { time: TIME[locale] });

export const Confirmed = shows(mapOf(confirmed('CONFIRMED')), ofState('CONFIRMED'), []);
export const ConfirmedSilent = shows(
  mapOf(confirmed('CONFIRMED', { confirmedByMe: false }), { processAnswers: false }),
  ({ t }) => t('admin.mapUpdate.silent'),
  [],
);
export const Publishing = shows(
  mapOf(confirmed('PUBLISHING', { confirmedByMe: false })),
  ofState('PUBLISHING'),
  [],
);
export const PublishingOtherImport = shows(
  mapOf(confirmed('PUBLISHING', { waitingForImport: true })),
  ({ t }) => t('admin.mapUpdate.otherImport'),
  [],
);
export const Published = shows(
  mapOf(confirmed('PUBLISHED', { ...published, report: noNews })),
  wasPublished,
  ['start'],
  async ({ t, canvas, locale }) => {
    await expect(canvas.queryByText(t('admin.mapUpdate.notDrawn', { count: 0 }))).toBeNull();
    const districts = ADDED[locale];
    await expect(canvas.queryByText(t('admin.mapUpdate.newDistricts', { districts }))).toBeNull();
  },
);
export const PublishedAll = shows(
  mapOf(confirmed('PUBLISHED', { ...published, notDrawn: 7 })),
  wasPublished,
  ['start'],
  async ({ t, canvas, locale }) => {
    await expect(canvas.getByText(t('admin.mapUpdate.notDrawn', { count: 7 }))).toBeVisible();
    const districts = ADDED[locale];
    await expect(canvas.getByText(t('admin.mapUpdate.newDistricts', { districts }))).toBeVisible();
  },
);
export const DisabledPublished = shows(
  mapOf(confirmed('PUBLISHED', published), { enabled: false }),
  wasPublished,
  ['start'],
  async ({ t, announced }) => void (await announced(t('admin.mapUpdate.cityDisabled'))),
);
export const PublishedOtherCityRuns = shows(
  mapOf(confirmed('PUBLISHED', published), { runningElsewhere: elsewhere }),
  wasPublished,
  [],
);
/** The same text as of a failed preparation: the map has not changed. */
export const FailedAfterConfirmation: Story = {
  args: {
    api: fakeMap(
      mapOf({ state: 'FAILED', confirmedByMe: true, failure: { code: 'PUBLISH_UNAVAILABLE' } }),
    ),
  },
  play: async (context) => {
    const { t, canvas, announced, buttons } = open(context);
    const reason = t('admin.mapUpdate.failure.PUBLISH_UNAVAILABLE');
    await announced(t('admin.mapUpdate.state.FAILED', { reason }));
    await expect(canvas.getByText(/map has not changed|Мапа не змінилася/)).toBeVisible();
    await buttons('start');
  },
};

export const CountingComplaints: Story = {
  args: { api: fakeMap(ready(), { getMapEffects: never }) },
  play: async (context) => {
    const { t, buttons, announced } = open(context);
    await announced(t('admin.mapUpdate.effects.loading'));
    await buttons('cancel');
  },
};
const counting = { isDown: true };
/** AC-07: without the figures nothing can be published. */
export const EffectsUnavailable: Story = {
  args: {
    api: fakeMap(ready(), {
      getMapEffects: () =>
        counting.isDown ? failsWith(503, 'SERVICE_UNAVAILABLE')() : Promise.resolve(effects),
    }),
  },
  beforeEach: () => {
    counting.isDown = true;
  },
  play: async (context) => {
    const { t, canvas, button, buttons, counted } = open(context);
    const alert = await canvas.findByRole('alert');
    await expect(alert).toHaveTextContent(t('admin.mapUpdate.effects.unavailable'));
    // Announced, and the focus stays where it was.
    await expect(document.body).toHaveFocus();
    await buttons('cancel', 'retry');
    counting.isDown = false;
    await userEvent.click(await button('retry'));
    await counted();
    await expect(document.body).not.toHaveFocus();
    await buttons('publish', 'cancel');
  },
};
/** A report without changes has nothing to publish and nothing to count. */
const same = fakeMap(mapOf({ state: 'READY', report: upToDate }));
export const NothingToPublish: Story = {
  args: { api: same },
  beforeEach: () => void same.getMapEffects.mockClear(),
  play: async (context) => {
    const { t, canvas, buttons } = open(context);
    await buttons('start');
    await expect(canvas.queryByText(t('admin.mapUpdate.effects.title'))).toBeNull();
    await expect(same.getMapEffects).not.toHaveBeenCalled();
  },
};

const answers = fakeMap(ready(), { cancelMapUpdate: failsWith(409, 'CONFLICT') });
/** AC-07: the state is read again with the same report, and the figures are not. */
export const EffectsOnce: Story = {
  args: { api: answers },
  beforeEach: () => {
    answers.getMapEffects.mockClear();
    answers.getMapUpdate.mockClear();
  },
  play: async (context) => {
    const { t, announced, counted, openDialog, inDialog, closed } = open(context);
    await counted();
    await openDialog();
    await userEvent.click(await inDialog('admin.mapUpdate.cancel'));
    await closed();
    await announced(t('admin.mapUpdate.cancelRefused'));
    await expect(answers.getMapUpdate).toHaveBeenCalledTimes(2);
    await expect(answers.getMapEffects.mock.calls.map(([...ids]) => ids.slice(0, 2))).toEqual([
      [adminCityA.id, 'update-1'],
    ]);
  },
};

const plain = fakeMap(ready());
/** AC-10: a confirmation by keyboard, without anything to check. */
export const Dialog: Story = {
  args: { api: plain },
  beforeEach: () => {
    plain.store(ready());
    plain.publishMapUpdate.mockClear();
  },
  play: async (context) => {
    const { t, city, title, announced, button, buttons, dialog } = open(context);
    const { dialogElement, inDialog, closed } = open(context);
    (await button('publish')).focus();
    await userEvent.keyboard('{Enter}');
    const element = await dialogElement();
    await expect(element).toHaveAccessibleName(t('admin.mapUpdate.publishTitle'));
    await expect(element).toHaveAccessibleDescription(t('admin.mapUpdate.publishText', { city }));
    await expect(element).toHaveTextContent(
      /cannot be undone in the panel|Скасувати це в панелі не можна/,
    );
    const asked = await dialog();
    await expect(asked.queryByRole('checkbox')).toBeNull();
    await expect(asked.queryByText(t('admin.mapUpdate.publishDisabled'))).toBeNull();
    await expect(plain.publishMapUpdate).not.toHaveBeenCalled();
    (await inDialog('admin.mapUpdate.publish')).focus();
    await userEvent.keyboard('{Enter}');
    await closed();
    await announced(t('admin.mapUpdate.state.CONFIRMED'));
    await buttons();
    // FocusWhenPublishGoes: the button that opened the dialog is gone.
    await waitFor(async () => expect(await title()).toHaveFocus());
    await expect(plain.publishMapUpdate.mock.calls).toEqual([[adminCityA.id, 'update-1', {}]]);
  },
};
export const DialogDisabledCity: Story = {
  args: { api: fakeMap(ready({}, { enabled: false })) },
  play: async (context) => {
    const { t, openDialog, dialog } = open(context);
    await openDialog('publish');
    await expect((await dialog()).getByText(t('admin.mapUpdate.publishDisabled'))).toBeVisible();
  },
};

const risky = fakeMap(ready({ warnings }));
const WARNINGS = {
  uk: [
    'Район Старий район зникає.',
    'Буде сховано понад 10% у місті: будівлі.',
    'Буде сховано понад 10% у районі Східний район: ділянки вулиць.',
    'Буде сховано понад 10% у районі Західний район: інші території.',
  ],
  en: [
    'District Old District disappears.',
    'More than 10% would be hidden in the city: buildings.',
    'More than 10% would be hidden in district Eastern District: street sections.',
    'More than 10% would be hidden in district West District: other areas.',
  ],
} as const;
/** AC-06: the dialog lists what to check, and the tick is needed. By keyboard only. */
export const DialogWithWarnings: Story = {
  args: { api: risky },
  beforeEach: () => {
    risky.store(ready({ warnings }));
    risky.publishMapUpdate.mockClear();
  },
  play: async (context) => {
    const { t, canvas, locale, button, announced, closed } = open(context);
    const { dialog, dialogElement, inDialog } = open(context);
    const listed = (place: HTMLElement) =>
      within(within(place).getByText(t('admin.mapUpdate.warnings.title')).parentElement!)
        .getAllByRole('listitem')
        .map(({ textContent }) => textContent);
    (await button('publish')).focus();
    await expect(listed(canvas.getByRole('main'))).toEqual(WARNINGS[locale]);
    await userEvent.keyboard('{Enter}');
    const element = await dialogElement();
    await expect(listed(element)).toEqual(WARNINGS[locale]);
    const asked = await dialog();
    const box = asked.getByRole('checkbox', { name: t('admin.mapUpdate.reviewed') });
    await expect(box).not.toBeChecked();
    const submit = await inDialog('admin.mapUpdate.publish');
    await expect(submit).toBeEnabled();
    submit.focus();
    await userEvent.keyboard('{Enter}');
    // Read out with the checkbox, which has the focus now.
    await waitFor(() => expect(box).toHaveFocus());
    await expect(box).toHaveAccessibleDescription(t('admin.mapUpdate.reviewedRequired'));
    await expect(box).toBeInvalid();
    await expect(element).toBeVisible();
    await expect(risky.publishMapUpdate).not.toHaveBeenCalled();
    await userEvent.keyboard(' ');
    await expect(box).toBeChecked();
    submit.focus();
    await userEvent.keyboard('{Enter}');
    await closed();
    await announced(t('admin.mapUpdate.state.CONFIRMED'));
    await expect(risky.publishMapUpdate.mock.calls).toEqual([
      [adminCityA.id, 'update-1', { reviewed: true }],
    ]);
  },
};
/** The error stays in sight, for the look of it and the check of the page. */
export const TickMissing: Story = {
  args: { api: fakeMap(ready({ warnings })) },
  play: async (context) => {
    const { t, openDialog, inDialog, dialog } = open(context);
    await openDialog('publish');
    await userEvent.click(await inDialog('admin.mapUpdate.publish'));
    const asked = await dialog();
    await expect(await asked.findByText(t('admin.mapUpdate.reviewedRequired'))).toBeVisible();
  },
};
const kept = fakeMap(ready());
export const DialogDismissed: Story = {
  args: { api: kept },
  play: async (context) => {
    const { button, openDialog, inDialog, dialogElement, closed } = open(context);
    await openDialog('publish');
    await userEvent.click(await inDialog('common.cancel'));
    await closed();
    await expect(await button('publish')).toHaveFocus();
    await openDialog('publish');
    // What the browser does when Escape is pressed.
    void fireEvent(await dialogElement(), new Event('cancel', { cancelable: true }));
    await closed();
    await expect(await button('publish')).toHaveFocus();
    await expect(kept.publishMapUpdate).not.toHaveBeenCalled();
  },
};

const EVERY_MS = 40;
const refused = fakeMap(ready(), { publishMapUpdate: failsWith(409, 'CONFLICT') });
/** AC-10: the dialog closes over the state of now. The message goes with the next state. */
export const PublishRefused409: Story = {
  args: { api: refused, everyMs: EVERY_MS },
  beforeEach: () => void refused.store(ready()),
  play: async (context) => {
    const { t, canvas, title, announced, buttons, openDialog, inDialog, closed } = open(context);
    await openDialog('publish');
    // Another admin was faster.
    refused.store(mapOf(confirmed('CONFIRMED', { confirmedByMe: false })));
    await userEvent.click(await inDialog('admin.mapUpdate.publish'));
    await closed();
    await announced(t('admin.mapUpdate.publishRefused'));
    await announced(t('admin.mapUpdate.state.CONFIRMED'));
    await buttons();
    await waitFor(async () => expect(await title()).toHaveFocus());
    // RefusalCleared.
    refused.store(mapOf(confirmed('PUBLISHING', { confirmedByMe: false })));
    await announced(t('admin.mapUpdate.state.PUBLISHING'));
    await expect(canvas.queryByText(t('admin.mapUpdate.publishRefused'))).toBeNull();
  },
};
const missing = fakeMap(ready(), { publishMapUpdate: failsWith(404, 'NOT_FOUND') });
export const PublishGone404: Story = {
  args: { api: missing },
  beforeEach: () => void missing.store(ready()),
  play: async (context) => {
    const { t, announced, buttons, openDialog, inDialog, closed } = open(context);
    await openDialog('publish');
    missing.store(mapOf({ state: 'EXPIRED' }));
    await userEvent.click(await inDialog('admin.mapUpdate.publish'));
    await closed();
    await announced(t('admin.mapUpdate.publishRefused'));
    await announced(t('admin.mapUpdate.state.EXPIRED'));
    await buttons('start');
  },
};
export const PublishUnavailable503: Story = {
  args: { api: fakeMap(ready(), { publishMapUpdate: failsWith(503, 'SERVICE_UNAVAILABLE') }) },
  play: async (context) => {
    const { t, openDialog, inDialog, dialog } = open(context);
    await openDialog('publish');
    await userEvent.click(await inDialog('admin.mapUpdate.publish'));
    // The question stays open, with what was wrong.
    await expect(await (await dialog()).findByText(t('problem.temporary'))).toBeVisible();
  },
};

const runs = fakeMap(mapOf(confirmed('CONFIRMED')));
/** AC-10: the state is read until the map is published, and the focus stays where it is. */
export const PollsWhilePublishing: Story = {
  args: { api: runs, everyMs: EVERY_MS },
  beforeEach: () => void runs.store(mapOf(confirmed('CONFIRMED'))),
  play: async (context) => {
    const page = open(context);
    const { t, canvas, announced, buttons } = page;
    const place = await announced(t('admin.mapUpdate.state.CONFIRMED'));
    const link = canvas.getByRole('link', { name: t('admin.allCities') });
    link.focus();
    runs.store(mapOf(confirmed('PUBLISHING')));
    await expect(await announced(t('admin.mapUpdate.state.PUBLISHING'))).toBe(place);
    runs.store(mapOf(confirmed('PUBLISHED', published)));
    await announced(wasPublished(page));
    await buttons('start');
    await expect(link).toHaveFocus();
    const readings = runs.getMapUpdate.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, EVERY_MS * 8));
    await expect(runs.getMapUpdate).toHaveBeenCalledTimes(readings);
  },
};
