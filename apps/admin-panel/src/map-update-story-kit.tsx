import type {
  AdminCity,
  CityMapUpdate,
  Locale,
  MapEffects,
  MapReport,
  MapUpdate,
  MapWarning,
} from '@msrp/contracts';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import type { MapUpdateApi } from './map-update.tsx';
import { adminCityA, adminCityB, fairTown, texts } from './story-kit.tsx';

/** Test data and helpers for the stories of the map update page only. */
const UPDATE: MapUpdate = {
  ...{ id: 'update-1', state: 'QUEUED', startedByMe: true, waitingForImport: false },
  // In Kyiv it is already the next day.
  startedAt: '2026-12-31T23:30:00.000Z',
};
const none = { added: 0, changed: 0, hidden: 0, returned: 0, keptAsEdited: 0 };
const counts = (building: [number, number], street: [number, number], area: [number, number]) => [
  { type: 'BUILDING' as const, now: building[0], hidden: building[1] },
  { type: 'STREET_SEGMENT' as const, now: street[0], hidden: street[1] },
  { type: 'AREA' as const, now: area[0], hidden: area[1] },
];
const west = { uk: 'Західний район', en: 'West District' };
const east = { uk: 'Східний район', en: 'Eastern District' };
export const report: MapReport = {
  ...{ upToDate: false, movedObjects: 3, editedDistricts: 2 },
  ...{ dataDate: '2026-12-30T22:30:00.000Z', mapPublishedAt: '2026-11-15T10:00:00.000Z' },
  objects: [
    {
      ...{ type: 'BUILDING', now: 12_345, added: 21, changed: 32, hidden: 43, returned: 54 },
      ...{ after: 12_377, keptAsEdited: 6 },
    },
    { type: 'STREET_SEGMENT', now: 10, after: 10, ...none },
    { type: 'AREA', now: 3, after: 3, ...none },
  ],
  districts: [
    { name: west, marks: [], objects: counts([12_000, 1], [5, 0], [2, 0]) },
    {
      ...{ name: east, oldName: { uk: 'Східний район', en: 'East District' } },
      ...{ marks: ['RENAMED', 'BOUNDARY'], objects: counts([300, 2], [3, 0], [1, 0]) },
    },
    {
      ...{ name: { uk: 'Північний район', en: 'North District' }, marks: ['NEW'] },
      objects: counts([0, 0], [0, 0], [0, 0]),
    },
    {
      ...{ name: { uk: 'Південний район', en: 'South District' }, marks: ['RETURNED'] },
      objects: counts([0, 0], [0, 0], [0, 0]),
    },
    {
      ...{ name: { uk: 'Старий район', en: 'Old District' }, marks: ['DISAPPEARING'] },
      objects: counts([45, 40], [2, 2], [0, 0]),
    },
  ],
  quality: {
    ...{ buildingsWithoutAddress: 1_234, objectsOutsideDistricts: 5, overlappingBuildings: 6 },
    ...{ overlappingDistricts: 7, distantLabels: 8 },
  },
};
export const upToDate: MapReport = {
  ...{ ...report, upToDate: true, movedObjects: 0, editedDistricts: 0 },
  objects: report.objects.map(({ type, now }) => ({ type, now, after: now, ...none })),
  districts: [{ name: west, marks: [], objects: counts([12_345, 0], [10, 0], [3, 0]) }],
};
const old = { uk: 'Старий район', en: 'Old District' };
/** What publishing `report` means for the open complaints. */
export const effects: MapEffects = {
  ...{ openOnHidden: 4, districts: [{ name: old, openComplaints: 3 }] },
};
export const warnings: MapWarning[] = [
  { kind: 'DISTRICT_DISAPPEARS', district: old },
  { kind: 'MANY_HIDDEN', type: 'BUILDING' },
  { kind: 'MANY_HIDDEN', type: 'STREET_SEGMENT', district: east },
  { kind: 'MANY_HIDDEN', type: 'AREA', district: west },
];
export const elsewhere = { cityId: adminCityB.id, name: adminCityB.name };

/** What the server says about `adminCityA`. */
export const mapOf = (
  update?: Partial<MapUpdate>,
  over: Partial<CityMapUpdate> = {},
): CityMapUpdate => ({
  ...{ cityId: adminCityA.id, cityName: adminCityA.name, enabled: true, hasSource: true },
  ...{ processAnswers: true, mapPublishedAt: '2026-11-15T10:00:00.000Z' },
  ...(update && { update: { ...UPDATE, ...update } }),
  ...over,
});

/** A server that keeps what it is told. `store` is what happens there meanwhile. */
export function fakeMap(
  start: CityMapUpdate = mapOf(),
  over: Partial<MapUpdateApi> = {},
  /** What the list of cities says about it besides. */
  own: Partial<AdminCity> = {},
) {
  let now = start;
  const store = (next: CityMapUpdate) => (now = next);
  const cities: AdminCity[] = [
    { ...adminCityA, enabled: start.enabled, ...own },
    ...[adminCityB, fairTown],
  ];
  return {
    listAdminCities: fn<MapUpdateApi['listAdminCities']>(() => Promise.resolve(cities)),
    getMapUpdate: fn<MapUpdateApi['getMapUpdate']>(
      over.getMapUpdate ?? (() => Promise.resolve(now)),
    ),
    startMapUpdate: fn<MapUpdateApi['startMapUpdate']>(
      over.startMapUpdate ?? (() => Promise.resolve(store({ ...now, update: UPDATE }))),
    ),
    cancelMapUpdate: fn<MapUpdateApi['cancelMapUpdate']>(
      over.cancelMapUpdate ??
        (() => Promise.resolve(store({ ...now, update: { ...now.update!, state: 'CANCELLED' } }))),
    ),
    publishMapUpdate: fn<MapUpdateApi['publishMapUpdate']>(
      over.publishMapUpdate ??
        (() => {
          const update: MapUpdate = { ...now.update!, state: 'CONFIRMED', confirmedByMe: true };
          return Promise.resolve(store({ ...now, update }));
        }),
    ),
    getMapEffects: fn<MapUpdateApi['getMapEffects']>(
      over.getMapEffects ?? (() => Promise.resolve(effects)),
    ),
    store,
  };
}
type ButtonKey = 'start' | 'cancel' | 'publish' | 'retry';

interface Shown {
  readonly canvasElement: HTMLElement;
  readonly globals: Record<string, unknown>;
}
/** The page as an admin meets it, in the language of the story. */
export function open({ canvasElement, globals }: Shown) {
  const t = texts(globals);
  const canvas = within(canvasElement);
  const locale: Locale = globals.locale === 'en' ? 'en' : 'uk';
  const city = adminCityA.name[locale];
  const main = () => within(canvas.getByRole('main'));
  const title = () =>
    canvas.findByRole('heading', { level: 1, name: t('admin.mapUpdate.title', { city }) });
  /** A text that is read out when it changes. */
  const announced = async (text: string) => {
    const found = await canvas.findByText(text);
    await expect(found).toBeVisible();
    await expect(found.closest('[role=status]')).not.toBeNull();
    return found;
  };
  const nameOf = (key: ButtonKey) =>
    key === 'retry' ? t('state.retry') : t(`admin.mapUpdate.${key}`);
  /** Exactly these, so none that publishes where it is not listed. */
  const buttons = async (...keys: ButtonKey[]) => {
    await title();
    await waitFor(() =>
      expect(
        main()
          .queryAllByRole('button')
          .map(({ textContent }) => textContent),
      ).toEqual(keys.map(nameOf)),
    );
  };
  const button = (key: ButtonKey) => main().findByRole('button', { name: nameOf(key) });
  /** The figures have arrived. Without them nothing can be published. */
  const counted = async () =>
    expect(
      await canvas.findByText(
        t('admin.mapUpdate.effects.onHidden', { count: effects.openOnHidden }),
      ),
    ).toBeVisible();
  const dialogElement = async () =>
    await waitFor(() => {
      const found = canvasElement.querySelector<HTMLElement>('dialog[open]');
      if (!found) throw new Error('No dialog is open');
      return found;
    });
  const dialog = async () => within(await dialogElement());
  const inDialog = async (
    key: 'common.cancel' | 'admin.mapUpdate.cancel' | 'admin.mapUpdate.publish',
  ) => (await dialog()).getByRole('button', { name: t(key) });
  const closed = () => waitFor(() => expect(canvasElement.querySelector('dialog')).toBeNull());
  const table = (key: 'objects' | 'districts') =>
    screen.findByRole('table', { name: t(`admin.mapUpdate.${key}.title`) });
  const openDialog = async (key: 'cancel' | 'publish' = 'cancel') => {
    await userEvent.click(await button(key));
    await dialog();
  };
  return {
    ...{ t, canvas, locale, city, main, title, announced, buttons, button, dialog, inDialog },
    ...{ closed, table, openDialog, counted, dialogElement },
  };
}
