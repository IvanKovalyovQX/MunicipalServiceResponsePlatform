import type {
  AddCategory,
  AdminCategory,
  AdminDepartment,
  City,
  ProblemCode,
  StaffMe,
} from '@msrp/contracts';
import { createI18n, toLocale } from '@msrp/i18n';
import { ApiError, type ApiErrorDetails } from '@msrp/ui/http';
import type { Decorator } from '@storybook/react-vite';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { fn } from 'storybook/test';
import type { CategoriesApi } from './categories.tsx';
import type { PersonActions } from './panel-page.tsx';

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
};
export const repair: AdminDepartment = {
  id: 'department-repair',
  name: { uk: 'Ремонтна служба', en: 'Repair service' },
  enabled: true,
};
export const closedDepartment: AdminDepartment = {
  id: 'department-closed',
  name: { uk: 'Закрита служба', en: 'Closed service' },
  enabled: false,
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
export function fakeApi(start: readonly AdminCategory[], over: Partial<CategoriesApi> = {}) {
  let list = [...start];
  const change = (id: string, next: Partial<AdminCategory>) => {
    list = list.map((it) => (it.id === id ? { ...it, ...next, version: it.version + 1 } : it));
    return list.find((it) => it.id === id) ?? roads;
  };
  return {
    listCategories: fn(() => Promise.resolve([...list])),
    listDepartments: fn(() => Promise.resolve([road, repair, closedDepartment])),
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
  } satisfies CategoriesApi;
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
