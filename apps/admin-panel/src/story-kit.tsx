import type {
  AddCategory,
  AddDepartment,
  AdminCategory,
  AdminDepartment,
  ChangeDepartment,
  City,
  ProblemCode,
  StaffMe,
} from '@msrp/contracts';
import { createI18n, toLocale } from '@msrp/i18n';
import { ApiError, type ApiErrorDetails } from '@msrp/ui/http';
import type { Decorator } from '@storybook/react-vite';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { MemoryRouter, useRoutes } from 'react-router';
import { fn, spyOn } from 'storybook/test';
import type { CategoriesApi } from './categories.tsx';
import type { DepartmentsApi } from './departments.tsx';
import type { PersonActions } from './panel-page.tsx';
import { panelRoutes } from './routes.tsx';
import { api, queryClient } from './session.ts';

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
export const never = (): Promise<never> => new Promise(() => undefined);
export const failsWith =
  (status: number, code: ProblemCode, details?: ApiErrorDetails) => (): Promise<never> =>
    Promise.reject(new ApiError(status, code, details));

/** Texts in the language that the story is shown in. */
export const texts = (globals: Record<string, unknown>) =>
  createI18n(toLocale(String(globals.locale))).t;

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
    spyOn(api, 'listCategories').mockResolvedValue([roads]),
    spyOn(api, 'listDepartments').mockResolvedValue([road]),
  ];
  return () => mocks.forEach((mock) => mock.mockRestore());
}
