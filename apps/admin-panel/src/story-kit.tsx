import type {
  AddCategory,
  AddDepartment,
  AddRejectionReason,
  AdminCategory,
  AdminCategoryRouting,
  AdminCity,
  AdminDepartment,
  AdminRejectionReason,
  AdminRoutingRule,
  AdminUnit,
  ChangeDepartment,
  ChangeRejectionReason,
  ChangeRoutingRule,
  ChangeCitySettings,
  City,
  CitySettings,
  Locale,
  ProblemCode,
  StaffMe,
} from '@msrp/contracts';
import { createI18n, toLocale } from '@msrp/i18n';
import { helpArticle, type HelpSlug } from '@msrp/ui/help';
import { ApiError, type ApiErrorDetails } from '@msrp/ui/http';
import type { Decorator } from '@storybook/react-vite';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { MemoryRouter, useRoutes } from 'react-router';
import { expect, fn, spyOn, waitFor, within } from 'storybook/test';
import type { CategoriesApi } from './categories.tsx';
import type { PanelCity } from './city-lists.ts';
import type { DepartmentsApi } from './departments.tsx';
import type { PersonActions } from './panel-page.tsx';
import type { ReasonsApi } from './reasons.tsx';
import { panelRoutes } from './routes.tsx';
import type { RoutingApi } from './routing.tsx';
import { api, queryClient } from './session.ts';
import type { SettingsApi } from './settings.tsx';

/** Test data and helpers for stories only. */
export const cityA: City = {
  id: '11111111-1111-4111-8111-111111111111',
  name: { uk: 'Тестове місто', en: 'Test City' },
  timezone: 'Europe/Kyiv',
  bbox: [0, 0, 1, 1],
  tilesUrl: 'http://localhost/a.pmtiles',
};
export const cityB: City = {
  ...cityA,
  id: '22222222-2222-4222-8222-222222222222',
  name: { uk: 'Інше місто', en: 'Other City' },
};
/** `cityA` as the pages of a city know it: open, and residents see it. */
export const openCity: PanelCity = {
  ...{ id: cityA.id, name: cityA.name, enabled: true, isPublic: true },
};
const toAdminCity = ({ id, name, timezone }: City, defaultLanguage: Locale): AdminCity => ({
  ...{ id, name, timezone, enabled: true, defaultLanguage, version: 1 },
});
export const adminCityA = toAdminCity(cityA, 'uk');
export const adminCityB = toAdminCity(cityB, 'en');
/** Disabled. In English it comes first, in Ukrainian last. */
export const fairTown: AdminCity = {
  ...{ id: '33333333-3333-4333-8333-333333333333', enabled: false, version: 4 },
  ...{ name: { uk: 'Ярмарок', en: 'Alpha City' }, timezone: 'Europe/Warsaw' },
  defaultLanguage: 'en',
};
export const road: AdminDepartment = {
  id: 'department-road',
  name: { uk: 'Дорожня служба', en: 'Road service' },
  enabled: true,
  version: 1,
};
export const repair: AdminDepartment = {
  id: 'department-repair',
  name: { uk: 'Ремонтна служба', en: 'Repair service' },
  enabled: true,
  version: 1,
};
export const closedDepartment: AdminDepartment = {
  id: 'department-closed',
  name: { uk: 'Закрита служба', en: 'Closed service' },
  enabled: false,
  version: 1,
};
export const roads: AdminCategory = {
  id: 'category-roads',
  name: { uk: 'Дорожнє покриття', en: 'Road surfacing' },
  examples: { uk: 'Яма на дорозі', en: 'A pothole' },
  ...{ enabled: true, departmentId: road.id, version: 1 },
};
export const repairs: AdminCategory = {
  id: 'category-repairs',
  name: { uk: 'Ремонтні роботи', en: 'Repair works' },
  examples: { uk: 'Зламана лавка', en: 'A broken bench' },
  ...{ enabled: false, departmentId: repair.id, version: 4 },
};
export const admin: StaffMe = {
  ...{ id: 'pl', name: 'Petro Koval', email: 'pl@example.test', role: 'PLATFORM_ADMIN' },
  ...{ city: null, units: [], locale: 'uk' },
  session: { idleSeconds: 1800, endsInSeconds: 43_200, warningSeconds: 300 },
};
export const person: PersonActions = {
  onLanguage: () => undefined,
  onSignOut: () => Promise.resolve(),
};
export const ready = <T,>(data: T) => ({ status: 'ready', data }) as const;
/** The cities, when their service is down. */
export const unreadable = {
  status: 'error',
  error: new ApiError(502, 'UPSTREAM_UNAVAILABLE'),
  retry: () => undefined,
} as const;
export const never = (): Promise<never> => new Promise(() => undefined);
export const failsWith =
  (status: number, code: ProblemCode, details?: ApiErrorDetails) => (): Promise<never> =>
    Promise.reject(new ApiError(status, code, details));

/** Texts in the language that the story is shown in. */
export const texts = (globals: Record<string, unknown>) =>
  createI18n(toLocale(String(globals.locale))).t;

/** Links to help: to an article from the page and in the header, only in the header, or none. */
export type HelpLinks = HelpSlug | 'header' | 'none';
interface Shown {
  readonly globals: Record<string, unknown>;
  readonly parameters: Record<string, unknown>;
}
/** stage1-help-admin AC-01 AC-03 AC-04. After every story: `parameters.help` says what is right. */
export async function expectHelp({ globals, parameters }: Shown) {
  const help = parameters.help as HelpLinks;
  const t = texts(globals);
  const links = (place: string) => [...document.querySelectorAll(`${place} a[href^="/help"]`)];
  // The whole panel first asks who is there.
  await waitFor(() =>
    expect(links('header').map(({ textContent }) => textContent)).toEqual(
      help === 'none' ? [] : [t('help.title')],
    ),
  );
  const inHeader = links('header');
  for (const link of inHeader) await expect(link).not.toHaveAttribute('target');
  const onPage = links('main');
  if (help === 'none' || help === 'header') {
    await expect(onPage).toEqual([]);
    return;
  }
  await expect(onPage.map((link) => link.getAttribute('href'))).toEqual([`/help/${help}`]);
  const { title } = helpArticle(toLocale(String(globals.locale)), help);
  await expect(onPage[0]).toHaveTextContent(t('help.link', { title }));
  await expect(onPage[0]).toHaveAttribute('target', '_blank');
}

/** The sizes of stage1-look-admin that the runner does not take by itself. */
export const SIZES = [
  [360, 640],
  [768, 800],
  [1023, 768],
  [1024, 768],
  [640, 400],
  [360, 400],
] as const;
export const COMPUTER = { windowSize: { width: 1280, height: 800 } } as const;
export const WIDE = { windowSize: { width: 1920, height: 1080 } } as const;
export const longName = { uk: 'Щ'.repeat(80), en: 'W'.repeat(80) };
/** A block of the product: rounded, with an edge that is seen. */
export async function expectBlock(element: Element) {
  const { borderTopStyle, borderTopWidth, borderTopLeftRadius } = getComputedStyle(element);
  await expect([borderTopStyle, borderTopWidth, borderTopLeftRadius]).toEqual([
    ...['solid', '1px', '14px'],
  ]);
}

/** The row of an entry. The stories play in a wide window, where a list is a table. */
export async function rowOf(canvasElement: HTMLElement, name: string): Promise<HTMLElement> {
  const row = (await within(canvasElement).findByRole('rowheader', { name })).closest('tr');
  if (!row) throw new Error('The name stands in no row');
  return row;
}
export const rowsIn = (canvasElement: HTMLElement) => [
  ...canvasElement.querySelectorAll<HTMLElement>('tr[data-entry]'),
];
/** Neither a table nor cards. */
export async function expectNothingListed(canvasElement: HTMLElement) {
  await expect(within(canvasElement).queryByRole('table')).toBeNull();
  await expect(within(canvasElement).queryByRole('article')).toBeNull();
  await expect(canvasElement.querySelector('[data-list], [data-entry]')).toBeNull();
}

/** A server that keeps what it is told. Each operation can be replaced by a refusal. */
export function fakeApi(
  start: readonly AdminCategory[],
  over: Partial<CategoriesApi & DepartmentsApi> = {},
) {
  let list = [...start];
  let departments = [road, repair, closedDepartment];
  const change = (id: string, next: Partial<AdminCategory>) => {
    list = list.map((it) => (it.id === id ? { ...it, ...next, version: it.version + 1 } : it));
    return list.find((it) => it.id === id) ?? roads;
  };
  return {
    listCategories: fn(() => Promise.resolve([...list])),
    listDepartments: fn(() => Promise.resolve([...departments])),
    addDepartment: fn((_cityId: string, { name }: AddDepartment) => {
      const added = { id: `department-${departments.length}`, name, enabled: true, version: 1 };
      departments = [...departments, added];
      return Promise.resolve(added);
    }),
    changeDepartment: fn((id: string, { name, version }: ChangeDepartment) => {
      const changed = { ...road, id, name, version: version + 1 };
      departments = departments.map((it) => (it.id === id ? changed : it));
      return Promise.resolve(changed);
    }),
    deleteDepartment: fn((id: string, version: number) => {
      departments = departments.filter((it) => it.id !== id || it.version !== version);
      return Promise.resolve();
    }),
    addCategory: fn((_cityId: string, content: AddCategory) => {
      const added = { ...content, id: `category-${list.length}`, enabled: true, version: 1 };
      list = [...list, added];
      return Promise.resolve(added);
    }),
    changeCategory: fn((id: string, next: Partial<AdminCategory>) =>
      Promise.resolve(change(id, next)),
    ),
    deleteCategory: fn((id: string, version: number) => {
      list = list.filter((it) => it.id !== id || it.version !== version);
      return Promise.resolve();
    }),
    ...over,
  } satisfies CategoriesApi & DepartmentsApi;
}

const named = (id: string, uk: string, en: string, active = true) => ({
  ...{ id, name: { uk, en }, active },
});
/** The order of their names differs between the languages. */
export const west = named('district-west', 'Західний район', 'West District');
export const east = named('district-east', 'Східний район', 'East District');
export const hill = named('district-hill', 'Іванівський район', 'Zelena District');
export const hidden = named('district-hidden', 'Автозаводський район', 'Autumn District', false);
const DISTRICTS = [west, east, hill, hidden];

export const unitId = (department: AdminDepartment, district: { id: string }) =>
  `${department.id}-${district.id}`;
export const units: AdminUnit[] = DISTRICTS.flatMap((district) =>
  [road, repair, closedDepartment].map((department) => ({
    ...{ id: unitId(department, district) },
    ...{ districtId: district.id, departmentId: department.id },
    ...{ districtName: district.name, districtActive: district.active },
    overdueThresholdPercent: 20,
  })),
);
/** A route of `district` to the unit that the department has there, or in another district. */
export const route = (
  district: typeof west,
  department: AdminDepartment | null,
  place = district,
): AdminRoutingRule => ({
  district,
  unit: department && {
    ...{ id: unitId(department, place), active: place.active },
    ...{ departmentId: department.id, departmentName: department.name },
    ...{ districtId: place.id, districtName: place.name },
  },
});
export const routed = (
  { id, name, enabled, departmentId }: AdminCategory,
  rules: AdminRoutingRule[],
): AdminCategoryRouting => ({ id, name, enabled, departmentId, rules });

/** As `fakeApi`, for the routes. */
export function fakeRouting(
  start: readonly AdminCategoryRouting[],
  over: Partial<RoutingApi> = {},
) {
  let list = [...start];
  return {
    listRouting: fn(() => Promise.resolve([...list])),
    listUnits: fn(() => Promise.resolve([...units])),
    listDepartments: fn(() => Promise.resolve([road, repair, closedDepartment])),
    changeRoute: fn((categoryId: string, districtId: string, { unitId: id }: ChangeRoutingRule) => {
      const district = DISTRICTS.find((it) => it.id === districtId) ?? west;
      const unit = units.find((it) => it.id === id);
      const department = [road, repair].find((it) => it.id === unit?.departmentId);
      const next = route(district, department ?? null);
      list = list.map((category) =>
        category.id === categoryId
          ? {
              ...category,
              rules: category.rules.map((it) => (it.district.id === districtId ? next : it)),
            }
          : category,
      );
      return Promise.resolve(next);
    }),
    ...over,
  } satisfies RoutingApi;
}

/** What every city starts with. */
export const initialSettings: CitySettings = {
  ...{ resolutionHours: 336, reopenWindowHours: 168, complaintsPerDay: 10 },
  ...{ maxPhotos: 5, maxPhotoBytes: 10_485_760, maxVideos: 1, maxVideoBytes: 104_857_600 },
};
/** As `fakeApi`, for the settings. `store` is a change by somebody else. */
export function fakeSettings(start = initialSettings, over: Partial<SettingsApi> = {}) {
  let stored = start;
  return {
    getSettings: fn<SettingsApi['getSettings']>(() => Promise.resolve({ ...stored })),
    changeSettings: fn((_cityId: string, { wanted }: ChangeCitySettings) => {
      stored = wanted;
      return Promise.resolve({ ...stored });
    }),
    store: (next: Partial<CitySettings>) => {
      stored = { ...stored, ...next };
    },
    ...over,
  };
}

const reasonOf = (id: string, uk: string, en: string, enabled = true): AdminRejectionReason => ({
  ...{ id, name: { uk, en }, enabled, version: 1 },
});
export const spam = reasonOf('reason-spam', 'Спам', 'Spam');
export const duplicate = reasonOf('reason-duplicate', 'Дублікат', 'Duplicate', false);
export const tooLittle = reasonOf(
  ...(['reason-little', 'Недостатньо інформації', 'Insufficient information'] as const),
);
/** As `fakeApi`, for the rejection reasons. `store` is a change by somebody else. */
export function fakeReasons(
  start: readonly AdminRejectionReason[] = [spam, duplicate, tooLittle],
  over: Partial<ReasonsApi> = {},
) {
  let list = [...start];
  const store = (id: string, next: Partial<ChangeRejectionReason>) => {
    list = list.map((it) => (it.id === id ? { ...it, ...next, version: it.version + 1 } : it));
    return list.find((it) => it.id === id) ?? spam;
  };
  return {
    listReasons: fn<ReasonsApi['listReasons']>(() => Promise.resolve([...list])),
    addReason: fn((_cityId: string, { name }: AddRejectionReason) => {
      const added = { id: `reason-${list.length}`, name, enabled: true, version: 1 };
      list = [...list, added];
      return Promise.resolve(added);
    }),
    changeReason: fn<ReasonsApi['changeReason']>((id, change) => {
      const known = list.find((it) => it.id === id);
      if (known?.version !== change.version) return failsWith(409, 'VERSION_CONFLICT')();
      const isSame =
        known.enabled === change.enabled &&
        JSON.stringify(known.name) === JSON.stringify(change.name);
      return Promise.resolve(isSame ? known : store(id, change));
    }),
    store,
    ...over,
  };
}

/** A cache of its own for every story. */
function OwnCache({ children }: { children: ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
export const inPanel: Decorator = (Story, { parameters }) => (
  <OwnCache>
    <MemoryRouter initialEntries={[(parameters.path as string | undefined) ?? '/']}>
      <Story />
    </MemoryRouter>
  </OwnCache>
);

/** The real pages with their addresses and the real session, with answers of its own. */
export function WholePanel() {
  const page = useRoutes(panelRoutes);
  return <QueryClientProvider client={queryClient}>{page}</QueryClientProvider>;
}
/** What `WholePanel` reads from now on. After `answerAs`. */
export const storedForAll = (settings: CitySettings) =>
  spyOn(api, 'getSettings').mockResolvedValue(settings);
/** Answers for `WholePanel`. `me` is who is signed in, if anybody. */
export function answerAs(me: StaffMe | null) {
  queryClient.clear();
  sessionStorage.clear();
  const getMe = spyOn(api, 'getMe');
  if (me) getMe.mockResolvedValue(me);
  else getMe.mockImplementation(failsWith(401, 'UNAUTHENTICATED'));
  const mocks = [
    getMe,
    spyOn(api, 'verifyTwoFactor').mockImplementation(() => {
      getMe.mockResolvedValue(admin);
      return Promise.resolve(admin);
    }),
    spyOn(api, 'listCities').mockResolvedValue([cityA]),
    spyOn(api, 'listAdminCities').mockResolvedValue([adminCityA]),
    spyOn(api, 'listCategories').mockResolvedValue([roads]),
    spyOn(api, 'listDepartments').mockResolvedValue([road]),
    spyOn(api, 'listRouting').mockResolvedValue([routed(roads, [route(west, road)])]),
    spyOn(api, 'listUnits').mockResolvedValue(units),
    spyOn(api, 'getSettings').mockResolvedValue(initialSettings),
    spyOn(api, 'listReasons').mockResolvedValue([spam, duplicate, tooLittle]),
    spyOn(api, 'getMapUpdate').mockResolvedValue({
      ...{ cityId: cityA.id, cityName: cityA.name, enabled: true, hasSource: true },
      processAnswers: true,
    }),
  ];
  return () => mocks.forEach((mock) => mock.mockRestore());
}
