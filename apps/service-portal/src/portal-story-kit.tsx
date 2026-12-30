import type { StaffMe } from '@msrp/contracts';
import { toLocale } from '@msrp/i18n';
import { helpArticle, type HelpSlug } from '@msrp/ui/help';
import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { screen, spyOn, userEvent, within } from 'storybook/test';
import { portalRoutes } from './routes.tsx';
import { queryClient } from './session.ts';
import { cities, petro, staff, unitsA } from './story-kit.tsx';

/** The whole portal with an invented server, for stories only. */
type Router = ReturnType<typeof createMemoryRouter>;
export let router: Router;

/** The whole portal as it is started, at one address. */
export function Portal({ path }: { path: string }) {
  const [own] = useState(
    () => (router = createMemoryRouter(portalRoutes, { initialEntries: [path] })),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={own} />
    </QueryClientProvider>
  );
}
export type Globals = Record<string, unknown>;

export const requested: string[] = [];
/** The queries of the requests, in the same order. */
export const queries: string[] = [];
export const askedWho = () => requested.filter((path) => path.endsWith('/staff/me')).length;
export type Visitor = StaffMe | 'nobody' | 'never' | 'failure';
let visitor: Visitor;
/** From now on the server knows somebody else, or nobody. */
export const becomes = (who: Visitor) => {
  visitor = who;
};

/** Answers of one story, by the end of the address. Without one the server answers as usual. */
export const answers = new Map<string, (query: URLSearchParams) => Promise<Response>>();

/** What the server answers. A problem has no more than its code. */
function answer(path: string, query: URLSearchParams): Promise<Response> {
  const refusal = (status: number, code: string) =>
    Promise.resolve(Response.json({ code, status }, { status }));
  if (path.endsWith('/staff/me')) {
    if (visitor === 'never') return new Promise(() => undefined);
    if (visitor === 'failure') return refusal(502, 'UPSTREAM_UNAVAILABLE');
    if (visitor === 'nobody') return refusal(401, 'UNAUTHENTICATED');
    return Promise.resolve(Response.json(visitor));
  }
  const own = [...answers].find(([end]) => path.endsWith(end))?.[1];
  if (own) return own(query);
  const list = [
    ['/staff/access-requests', [petro]],
    ['/staff/accounts', staff],
    ['/units', unitsA],
    ['/cities', cities],
  ] as const;
  const items = list.find(([end]) => path.endsWith(end))?.[1] ?? [];
  return Promise.resolve(Response.json({ items, nextCursor: null }));
}
export const visitedBy = (who: Visitor) => () => {
  visitor = who;
  requested.length = 0;
  queries.length = 0;
  answers.clear();
  queryClient.clear();
  sessionStorage.clear();
  const fetching = spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = new URL(input instanceof Request ? input.url : input, location.href);
    requested.push(url.pathname);
    queries.push(url.search);
    return answer(url.pathname, url.searchParams);
  });
  return () => {
    fetching.mockRestore();
    queryClient.clear();
    sessionStorage.clear();
  };
};

/** The browser counts only real clicks, and the focus follows a person, not a redirect. */
export const withActivePerson = (who: Visitor) => () => {
  const restore = visitedBy(who)();
  Object.defineProperty(navigator, 'userActivation', {
    configurable: true,
    value: { hasBeenActive: true, isActive: true },
  });
  return () => {
    Reflect.deleteProperty(navigator, 'userActivation');
    restore();
  };
};

export const titleOf = (globals: Globals, slug: HelpSlug) =>
  helpArticle(toLocale(String(globals.locale)), slug).title;
export const heading = (name: string | RegExp) => screen.findByRole('heading', { level: 1, name });
export const main = () => within(screen.getByRole('main'));
/** Before sign-in the page has no navigation at all. */
export const menu = () => screen.queryByRole('navigation');
export const hrefs = (element: HTMLElement) =>
  within(element)
    .getAllByRole('link')
    .map((link) => link.getAttribute('href'));
export const now = () => router.state.location.pathname + router.state.location.search;
export const follow = async (name: string) =>
  userEvent.click(await main().findByRole('link', { name }));
