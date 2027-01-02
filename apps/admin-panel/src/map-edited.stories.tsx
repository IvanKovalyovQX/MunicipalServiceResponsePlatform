import type { LocalizedText, MapReport, MapUpdate } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { fakeMap, mapOf, open, report, upToDate } from './map-update-story-kit.tsx';
import { MapUpdatePage } from './map-update.tsx';
import { adminCityA, expectHelp, inPanel, person, SIZES } from './story-kit.tsx';

/** stage3-edited-borders AC-05 AC-07 AC-NFR-02 ADM-02 ADM-04 D-02 */
const meta: Meta<typeof MapUpdatePage> = {
  title: 'Admin/Map update: districts with edited borders',
  component: MapUpdatePage,
  decorators: [inPanel],
  parameters: { help: 'map-update', header: true, windows: SIZES },
  afterEach: expectHelp,
  args: { person, cityId: adminCityA.id, api: fakeMap(), everyMs: 3_600_000 },
};
export default meta;
type Story = StoryObj<typeof MapUpdatePage>;
type Page = ReturnType<typeof open>;
type District = MapReport['districts'][number];

const kept = (uk: string, en: string, edited: District['edited']): District => ({
  ...{ name: { uk, en }, marks: [], objects: report.districts[0]!.objects },
  ...(edited && { edited }),
});
const OTHER: LocalizedText = { uk: 'Східний район', en: 'Eastern District' };
const KEPT = [
  kept('Північний район', 'North District', { isGone: false, otherBoundary: false }),
  kept('Нагірний район', 'Upper District', { isGone: true, otherBoundary: false }),
  kept('Верхній район', 'Upper District', {
    ...{ isGone: false, otherName: { uk: 'Східний район', en: 'East District' } },
    otherBoundary: false,
  }),
  kept('Східний район', 'East District', { isGone: false, otherName: OTHER, otherBoundary: true }),
];
const withKept = (of: MapReport): MapReport => ({
  ...{ ...of, editedDistricts: KEPT.length, districts: [of.districts[0]!, ...KEPT] },
});
const LINES = {
  uk: [
    'Північний район: в OpenStreetMap та сама назва й межа.',
    'Нагірний район: в OpenStreetMap цього району вже немає.',
    'Верхній район: в OpenStreetMap він називається Східний район / East District.',
    'Східний район: в OpenStreetMap він називається Східний район / Eastern District.',
    'Східний район: в OpenStreetMap його межа інша.',
  ],
  en: [
    'North District: OpenStreetMap has the same name and border.',
    'Upper District: OpenStreetMap no longer has this district.',
    'Upper District: in OpenStreetMap it is named Східний район / East District.',
    'East District: in OpenStreetMap it is named Східний район / Eastern District.',
    'East District: in OpenStreetMap its border is different.',
  ],
} as const;

const countOf = ({ t, canvas }: Page, count: number) =>
  canvas.findByText(t('admin.mapUpdate.editedDistricts', { count }));
/** The list that has the count as its name. */
const listOf = ({ t, main }: Page, count: number) =>
  main().queryByRole('list', { name: t('admin.mapUpdate.editedDistricts', { count }) });
const shows = (update: Partial<MapUpdate>, count: number, hasList: boolean): Story => ({
  args: { api: fakeMap(mapOf(update)) },
  play: async (context) => {
    const page = open(context);
    await page.title();
    const text = await countOf(page, count);
    await expect(text).toBeVisible();
    const list = listOf(page, count);
    if (!hasList) {
      await expect(list).toBeNull();
      await expect(
        page.canvas.queryByText(/OpenStreetMap.*(район|district|border|межа)/),
      ).toBeNull();
      return;
    }
    await expect(text.nextElementSibling).toBe(list);
    const lines = [...list!.querySelectorAll('li')].map(({ textContent }) => textContent);
    await expect(lines).toEqual(LINES[page.locale]);
  },
});

export const Ready = shows({ state: 'READY', report: withKept(report) }, 4, true);
export const UpToDate = shows({ state: 'READY', report: withKept(upToDate) }, 4, true);
export const Published = shows(
  {
    ...{ state: 'PUBLISHED', report: withKept(report), confirmedByMe: true },
    ...{ publishedAt: '2027-01-01T04:05:00.000Z', notDrawn: 0 },
  },
  ...([4, true] as const),
);
/** Made before the report had these facts. */
export const OlderReport = shows({ state: 'READY', report }, 2, false);
export const NothingKept = shows({ state: 'READY', report: upToDate }, 0, false);

export const NameTaken: Story = {
  args: {
    api: fakeMap(
      mapOf({
        state: 'FAILED',
        failure: { code: 'DISTRICT_NAME_TAKEN', districts: [KEPT[3]!.name, KEPT[1]!.name] },
      }),
    ),
  },
  play: async (context) => {
    const { t, announced, buttons, locale } = open(context);
    const districts = {
      uk: 'Східний район, Нагірний район',
      en: 'East District, Upper District',
    }[locale];
    const reason = t('admin.mapUpdate.failure.DISTRICT_NAME_TAKEN', { districts });
    await expect(reason).toContain(districts);
    await announced(t('admin.mapUpdate.state.FAILED', { reason }));
    await buttons('start');
  },
};

const LONG: LocalizedText = {
  uk: 'Староконстантинопільськопереяславськохмельницький район міста',
  en: 'Northwesternsuperextraordinarilyunbrokennameofa District City',
};
/** Without a space to break it at, and in no language. */
const ONE_WORD: LocalizedText = { uk: 'W'.repeat(60), en: 'V'.repeat(60) };
const longReport: MapReport = {
  ...{ ...report, editedDistricts: 1 },
  districts: [kept(LONG.uk, LONG.en, { isGone: false, otherName: ONE_WORD, otherBoundary: true })],
};
export const LongNamesOnAPhone: Story = {
  parameters: { windowSize: { width: 360, height: 640 } },
  args: { api: fakeMap(mapOf({ state: 'READY', report: longReport })) },
  play: async (context) => {
    const page = open(context);
    await countOf(page, 1);
    await expect(window.innerWidth).toBe(360);
    await expect(listOf(page, 1)!.querySelectorAll('li')).toHaveLength(2);
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  },
};

/** stage3-district-follow AC-05 AC-11 (the page only) ADM-04 G-1 */
export const FollowsOpenStreetMap: Story = {
  args: {
    api: fakeMap(
      mapOf({
        ...{ state: 'READY', report },
        warnings: [{ kind: 'FOLLOWS_OSM', district: KEPT[0]!.name }],
      }),
    ),
  },
  play: async (context) => {
    const { t, canvas, button, counted, locale } = open(context);
    // All objects that the update hides in the city, of every type.
    const count = report.objects.reduce((sum, { hidden }) => sum + hidden, 0);
    await expect(count).toBeGreaterThan(0);
    const district = KEPT[0]!.name[locale];
    const text = t('admin.mapUpdate.warnings.followsOsm', { district, count });
    await expect(await canvas.findByText(text)).toBeVisible();
    await counted();
    await userEvent.click(await button('publish'));
    const dialog = await waitFor(() => {
      const found = document.querySelector<HTMLElement>('dialog[open]');
      if (!found) throw new Error('No dialog is open');
      return within(found);
    });
    await expect(dialog.getByText(text)).toBeVisible();
    await expect(
      dialog.getByRole('checkbox', { name: t('admin.mapUpdate.reviewed') }),
    ).not.toBeChecked();
  },
};
