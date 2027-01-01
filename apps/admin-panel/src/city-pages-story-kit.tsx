import type { AdminCity, City } from '@msrp/contracts';
import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { expect, screen, spyOn, userEvent, waitFor } from 'storybook/test';
import { panelRoutes } from './routes.tsx';
import { api, queryClient } from './session.ts';
import { admin, adminCityA, answerAs, cityA, texts } from './story-kit.tsx';

/** The whole panel at an address of a city, with what the two lists and the catalog answer. */
type Router = ReturnType<typeof createMemoryRouter>;
let router: Router;
export const pathNow = () => router.state.location.pathname;
export function Panel({ path }: { path: string }) {
  const [own] = useState(
    () => (router = createMemoryRouter(panelRoutes, { initialEntries: [path] })),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={own} />
    </QueryClientProvider>
  );
}
export const HOME = `/cities/${cityA.id}`;
export const ENDS = [
  ...['', '/departments', '/routes', '/settings', '/rejection-reasons', '/overdue-thresholds'],
];
const CATALOG = [
  ...(['listCategories', 'listDepartments', 'listRouting', 'listUnits'] as const),
  ...(['getSettings', 'listReasons'] as const),
];

interface Answers {
  readonly all: () => Promise<AdminCity[]>;
  readonly open: () => Promise<City[]>;
  /** What the catalog says about every city. */
  readonly catalog?: (() => Promise<never>) | undefined;
}
export const answers = (given: Answers) => () => {
  const restore = answerAs(admin);
  spyOn(api, 'listAdminCities').mockImplementation(given.all);
  spyOn(api, 'listCities').mockImplementation(given.open);
  if (given.catalog) {
    for (const name of CATALOG) spyOn(api, name).mockImplementation(given.catalog);
  }
  // The panel itself asks a failed service again twice, after a wait.
  const before = queryClient.getDefaultOptions();
  queryClient.setDefaultOptions({ queries: { ...before.queries, retry: false } });
  // The focus follows a person, not a page that opens by itself.
  Object.defineProperty(navigator, 'userActivation', {
    configurable: true,
    value: { hasBeenActive: true, isActive: true },
  });
  return () => {
    Reflect.deleteProperty(navigator, 'userActivation');
    queryClient.setDefaultOptions(before);
    restore();
  };
};
export const listed =
  (over: Partial<AdminCity> = {}) =>
  () =>
    Promise.resolve([{ ...adminCityA, ...over }]);
export const published = () => Promise.resolve([cityA]);
export const nobody = () => Promise.resolve([]);

export type Globals = Record<string, unknown>;

export const nameOf = (globals: Globals) => cityA.name[globals.locale === 'en' ? 'en' : 'uk'];
export const title = (name: string) => screen.findByRole('heading', { level: 1, name });
export async function goTo(path: string) {
  const before = document.querySelector('main h1');
  const isNew = router.state.location.pathname !== path;
  await router.navigate(path);
  // Each address has a page of its own, and the one before it must not be read.
  if (isNew) await waitFor(() => expect(before?.isConnected).toBe(false));
}
/** The same at each of the six addresses. */
export async function walk(check: () => Promise<void>) {
  for (const end of ENDS) {
    await goTo(HOME + end);
    await check();
    await expect(router.state.location.pathname).toBe(HOME + end);
  }
}
export const tryAgain = (globals: Globals) =>
  userEvent.click(screen.getByRole('button', { name: texts(globals)('state.retry') }));
