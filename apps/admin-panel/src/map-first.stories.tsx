import type { AdminCity, CityMapUpdate, MapReport, MapUpdate } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor } from 'storybook/test';
import { effects, fakeMap, mapOf, open, report } from './map-update-story-kit.tsx';
import { MapUpdatePage } from './map-update.tsx';
import { adminCityA, expectHelp, inPanel, person, SIZES } from './story-kit.tsx';

/** stage3-new-city AC-10 AC-NFR-01 ADM-01: the map of a city that is not open yet. */
const meta: Meta<typeof MapUpdatePage> = {
  title: 'Admin/First map',
  component: MapUpdatePage,
  decorators: [inPanel],
  parameters: { help: 'map-update', header: true, forced: true, windows: SIZES },
  afterEach: expectHelp,
  args: { person, cityId: adminCityA.id, api: fakeMap(), everyMs: 3_600_000 },
};
export default meta;
type Story = StoryObj<typeof MapUpdatePage>;
type Page = ReturnType<typeof open>;

const source = { relationId: 421866, districtLevel: 10 };
const waiting: Partial<AdminCity> = { awaitsOpening: true, hasMap: false, source };
const PUBLISHED_AT = '2027-01-01T04:05:00.000Z';
const TIME = { uk: '1 січня 2027 р. о 06:05', en: '1 January 2027 at 06:05' } as const;
const firstReport: MapReport = {
  ...{ ...report, mapPublishedAt: undefined, movedObjects: 0, editedDistricts: 0 },
  sourceName: { uk: 'Тестове місто', en: 'Test City' },
  districts: report.districts.map(({ name, objects }) => ({ name, objects, marks: ['NEW'] })),
};
/** A city without a map. */
const first = (update?: Partial<MapUpdate>, over: Partial<CityMapUpdate> = {}) =>
  mapOf(update, { enabled: false, mapPublishedAt: undefined, ...over });
const newCity = (state: CityMapUpdate, own: Partial<AdminCity> = {}) =>
  fakeMap(
    state,
    { getMapEffects: () => Promise.resolve({ ...effects, districts: [] }) },
    { ...waiting, ...own },
  );
const ready = (given: MapReport = firstReport) =>
  first({ state: 'READY', report: given, warnings: [{ kind: 'FIRST_MAP' }] });

const expectNew = async ({ t, canvas, announced }: Page) => {
  const line = { relation: '421866', level: '10' };
  await expect(await canvas.findByText(t('admin.mapUpdate.source', line))).toBeVisible();
  await announced(t('admin.mapUpdate.first.notOpen'));
  await expect(canvas.getByText(t('admin.mapUpdate.first.intro'))).toBeVisible();
  for (const key of ['cityDisabled', 'intro'] as const) {
    await expect(canvas.queryByText(t(`admin.mapUpdate.${key}`))).toBeNull();
  }
};
const expectNoDistrictAdvice = ({ canvas }: Page) =>
  expect(canvas.queryByText(/^(New districts|Нові райони):/)).toBeNull();

export const NewNoUpdate: Story = {
  args: { api: newCity(first()) },
  play: async (context) => {
    const page = open(context);
    await expectNew(page);
    await expect(page.canvas.getByText(page.t('admin.mapUpdate.notPublished'))).toBeVisible();
    await page.buttons('start');
  },
};

const reportWith = (given: MapReport, shown: (page: Page) => string | undefined): Story => ({
  args: { api: newCity(ready(given)) },
  play: async (context) => {
    const page = open(context);
    await expectNew(page);
    await page.counted();
    const { t, canvas } = page;
    await expect(canvas.getByText(t('admin.mapUpdate.warnings.firstMap'))).toBeVisible();
    const text = shown(page);
    if (text) await expect(canvas.getByText(text)).toBeVisible();
    const both = /Name in OpenStreetMap|has no name|Назва в OpenStreetMap|не має назви/;
    await expect(canvas.queryAllByText(both)).toHaveLength(text ? 1 : 0);
    await expectNoDistrictAdvice(page);
    await page.buttons('publish', 'cancel');
  },
});
export const FirstReport = reportWith(firstReport, ({ t, locale }) =>
  t('admin.mapUpdate.first.sourceName', { name: firstReport.sourceName![locale] }),
);
export const FirstReportNoName = reportWith({ ...firstReport, sourceName: null }, ({ t }) =>
  t('admin.mapUpdate.first.sourceNoName'),
);
/** One that was stored before the name was asked. */
export const FirstReportOldShape = reportWith(
  { ...firstReport, sourceName: undefined },
  () => undefined,
);

const asked = newCity(ready());
/** By keyboard: nothing is sent without the tick. */
export const FirstDialog: Story = {
  args: { api: asked },
  beforeEach: () => {
    asked.store(ready());
    asked.publishMapUpdate.mockClear();
  },
  play: async (context) => {
    const { t, city, title, button, dialog, dialogElement, inDialog, closed } = open(context);
    (await button('publish')).focus();
    await userEvent.keyboard('{Enter}');
    const element = await dialogElement();
    await expect(element).toHaveAccessibleDescription(
      t('admin.mapUpdate.first.publishText', { city }),
    );
    const inside = await dialog();
    await expect(inside.getByText(t('admin.mapUpdate.warnings.firstMap'))).toBeVisible();
    await expect(inside.queryByText(t('admin.mapUpdate.publishDisabled'))).toBeNull();
    const tick = inside.getByRole('checkbox', { name: t('admin.mapUpdate.reviewed') });
    (await inDialog('admin.mapUpdate.publish')).focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(tick).toHaveFocus());
    await expect(tick).toHaveAccessibleDescription(t('admin.mapUpdate.reviewedRequired'));
    await expect(asked.publishMapUpdate).not.toHaveBeenCalled();
    await userEvent.keyboard(' ');
    (await inDialog('admin.mapUpdate.publish')).focus();
    await userEvent.keyboard('{Enter}');
    await closed();
    await waitFor(async () => expect(await title()).toHaveFocus());
    await expect(asked.publishMapUpdate.mock.calls).toEqual([
      [adminCityA.id, 'update-1', { reviewed: true }],
    ]);
  },
};

/** AC-NFR-01: the page is checked as a story leaves it, so this one leaves the dialog open. */
export const FirstDialogOpen: Story = {
  args: { api: newCity(ready()) },
  play: async (context) => {
    const { t, button, dialog, inDialog } = open(context);
    await userEvent.click(await button('publish'));
    await userEvent.click(await inDialog('admin.mapUpdate.publish'));
    const tick = (await dialog()).getByRole('checkbox', { name: t('admin.mapUpdate.reviewed') });
    await waitFor(() => expect(tick).toHaveFocus());
  },
};

const confirmed = { confirmedByMe: true, report: firstReport };
export const NewPublishing: Story = {
  args: { api: newCity(first({ ...confirmed, state: 'PUBLISHING' })) },
  play: async (context) => {
    const page = open(context);
    await expectNew(page);
    await page.announced(page.t('admin.mapUpdate.first.publishing'));
    await page.buttons();
  },
};
const publishedNow = { state: 'PUBLISHED', publishedAt: PUBLISHED_AT, notDrawn: 0 } as const;
export const NewPublished: Story = {
  args: {
    api: newCity(first({ ...confirmed, ...publishedNow }, { mapPublishedAt: PUBLISHED_AT }), {
      hasMap: true,
    }),
  },
  play: async (context) => {
    const page = open(context);
    const { t, canvas, locale } = page;
    await expectNew(page);
    await page.announced(t('admin.mapUpdate.first.published', { time: TIME[locale] }));
    await expect(canvas.getByText(t('admin.mapUpdate.first.next'))).toBeVisible();
    await expectNoDistrictAdvice(page);
    await page.buttons('start');
  },
};
/** Opened after that: its new units need people now. */
export const PublishedFirstOpen: Story = {
  args: {
    api: fakeMap(mapOf({ ...confirmed, ...publishedNow }, { mapPublishedAt: PUBLISHED_AT })),
  },
  play: async (context) => {
    const { t, canvas, locale, announced } = open(context);
    await announced(t('admin.mapUpdate.first.publishedOpen', { time: TIME[locale] }));
    await expect(canvas.queryByText(t('admin.mapUpdate.first.next'))).toBeNull();
    await expect(canvas.getByText(/^(New districts|Нові райони):/)).toBeVisible();
    await expect(canvas.getByText(t('admin.mapUpdate.intro'))).toBeVisible();
  },
};

const failed = (
  api: ReturnType<typeof fakeMap>,
  key: 'first.noDistricts' | 'first.noObjects' | 'failure.NO_OBJECTS',
): Story => ({
  args: { api },
  play: async (context) => {
    const { t, announced, buttons } = open(context);
    const reason = t(`admin.mapUpdate.${key}`);
    await announced(t('admin.mapUpdate.state.FAILED', { reason }));
    await buttons('start');
  },
});
const failure = (code: 'NO_DISTRICTS' | 'NO_OBJECTS') => ({
  ...{ state: 'FAILED' as const, failure: { code } },
});
export const NewNoDistricts = failed(newCity(first(failure('NO_DISTRICTS'))), 'first.noDistricts');
export const NewNoObjects = failed(newCity(first(failure('NO_OBJECTS'))), 'first.noObjects');
export const OpenCityNoObjects = failed(
  fakeMap(mapOf(failure('NO_OBJECTS'))),
  'failure.NO_OBJECTS',
);
