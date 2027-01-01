import type { AdminCity, CityMapUpdate, MapReport } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor } from 'storybook/test';
import { effects, fakeMap, mapOf, open, upToDate } from './map-update-story-kit.tsx';
import { MapUpdatePage } from './map-update.tsx';
import { adminCityA, expectHelp, inPanel, longName, person, SIZES } from './story-kit.tsx';

/** stage3-new-city-versions AC-06 AC-09 AC-NFR-01 ADM-01: a map that was made for an older version. */
const meta: Meta<typeof MapUpdatePage> = {
  title: 'Admin/Outdated map',
  component: MapUpdatePage,
  decorators: [inPanel],
  parameters: { help: 'map-update', header: true, forced: true, windows: SIZES },
  afterEach: expectHelp,
  args: { person, cityId: adminCityA.id, api: fakeMap(), everyMs: 3_600_000 },
};
export default meta;
type Story = StoryObj<typeof MapUpdatePage>;
type Page = ReturnType<typeof open>;

/** As the specification approved it. */
const OUTDATED = {
  uk: 'Пошук у цьому місті не працює, доки його мапу не оновлено: почніть оновлення та опублікуйте мапу, навіть якщо змін немає.',
  en: 'Search does not work in this city until its map is renewed: start an update and publish the map, even if nothing has changed.',
} as const;
const outdated = (over: Partial<CityMapUpdate> = {}, update?: CityMapUpdate['update']) =>
  mapOf(update, { mapOutdated: true, ...over });
const says = (page: Page) => page.announced(OUTDATED[page.locale]);
const saysNothing = async ({ canvas, locale, title }: Page) => {
  await title();
  await expect(canvas.queryByText(OUTDATED[locale])).toBeNull();
};

const notice = (
  state: CityMapUpdate,
  own: Partial<AdminCity>,
  besides?: 'cityDisabled' | 'first.notOpen',
): Story => ({
  args: { api: fakeMap(state, {}, own) },
  play: async (context) => {
    const page = open(context);
    await says(page);
    if (besides) await page.announced(page.t(`admin.mapUpdate.${besides}`));
    await page.buttons('start');
  },
});
export const OutdatedOpen = notice(outdated(), {});
export const OutdatedWaiting = notice(
  outdated({ enabled: false }),
  { awaitsOpening: true, hasMap: true },
  'first.notOpen',
);
export const OutdatedDisabled = notice(outdated({ enabled: false }), {}, 'cityDisabled');

/** It could not be updated here, so the advice would be wrong. */
export const OutdatedWithoutSource: Story = {
  args: { api: fakeMap(outdated({ hasSource: false })) },
  play: async (context) => {
    const page = open(context);
    await page.announced(page.t('admin.mapUpdate.noSource'));
    await saysNothing(page);
    await page.buttons();
  },
};
export const Current: Story = {
  args: { api: fakeMap(mapOf()) },
  play: async (context) => {
    const page = open(context);
    await page.buttons('start');
    await saysNothing(page);
  },
};

/** What the server says after the publication has ended. */
const ends = fakeMap(outdated());
const published = mapOf({
  ...{ state: 'PUBLISHED', report: { ...upToDate, upToDate: false }, confirmedByMe: true },
  ...{ publishedAt: '2027-01-01T04:05:00.000Z', notDrawn: 0 },
});
export const GoneAfterPublication: Story = {
  args: { api: ends, everyMs: 200 },
  beforeEach: () => void ends.store(outdated({}, mapOf({ state: 'PUBLISHING' }).update)),
  play: async (context) => {
    const page = open(context);
    await says(page);
    ends.store(published);
    await page.buttons('start');
    await waitFor(() => expect(page.canvas.queryByText(OUTDATED[page.locale])).toBeNull());
  },
};

/** Nothing would change, and the search needs a new release all the same. */
const sameData: MapReport = { ...upToDate, upToDate: false };
const ready = outdated({}, mapOf({ state: 'READY', report: sameData, warnings: [] }).update);
const without = fakeMap(ready, {
  getMapEffects: () => Promise.resolve({ ...effects, openOnHidden: 0, districts: [] }),
});
export const ReportWithoutChanges: Story = {
  args: { api: without },
  beforeEach: () => {
    without.store(ready);
    without.publishMapUpdate.mockClear();
  },
  play: async (context) => {
    const page = open(context);
    const { t, canvas, announced, buttons, button, dialogElement, inDialog, closed } = page;
    await says(page);
    await announced(t('admin.mapUpdate.state.READY'));
    await expect(canvas.queryByText(t('admin.mapUpdate.upToDate'))).toBeNull();
    await buttons('publish', 'cancel');
    const publish = await button('publish');
    for (let steps = 0; steps < 30 && document.activeElement !== publish; steps++) {
      await userEvent.tab();
    }
    await expect(publish).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await dialogElement();
    (await inDialog('admin.mapUpdate.publish')).focus();
    await userEvent.keyboard('{Enter}');
    await closed();
    await announced(t('admin.mapUpdate.state.CONFIRMED'));
    await expect(without.publishMapUpdate.mock.calls).toEqual([[adminCityA.id, 'update-1', {}]]);
  },
};
/** The same figures for a current map, as before. */
export const CurrentReportWithoutChanges: Story = {
  args: { api: fakeMap(mapOf({ state: 'READY', report: upToDate })) },
  play: async (context) => {
    const page = open(context);
    await page.announced(page.t('admin.mapUpdate.upToDate'));
    await page.buttons('start');
    await saysNothing(page);
  },
};

/** The runner looks for sideways scrolling in every window of `SIZES`, and here in a wide one. */
const long = (state: CityMapUpdate, button: 'start' | 'publish'): Story => ({
  parameters: { windows: [...SIZES, [1280, 800]] },
  args: {
    api: fakeMap({ ...state, cityName: longName }, {}, { name: longName }),
  },
  play: async ({ canvasElement, globals }) => {
    const { canvas, button: find, locale } = open({ canvasElement, globals });
    await expect(await canvas.findByText(OUTDATED[locale])).toBeVisible();
    await expect(await find(button)).toBeVisible();
    await expect(canvas.getByRole('heading', { level: 1 })).toHaveTextContent(longName[locale]);
  },
});
export const LongNotice = long(outdated(), 'start');
export const LongReportWithoutChanges = long(ready, 'publish');
