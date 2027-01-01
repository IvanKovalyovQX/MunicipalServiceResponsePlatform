import type { City, District, GeoObject, Locale, Me, PublicComplaint } from '@msrp/contracts';
import { createI18n, I18nextProvider, startBrowserI18n } from '@msrp/i18n';
import { publicPage } from '@msrp/ui/complaints/story-data';
import { ApiError } from '@msrp/ui/http';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { expect, screen, spyOn, userEvent, waitFor } from 'storybook/test';
import { MapParts } from './map-parts.ts';
import { routes } from './routes.tsx';
import { api } from './session.tsx';
import { resident } from './story-kit.tsx';

/** For stories only: the whole application with its real pages, and a server that is made up. */
const box = { bbox: [0, 0, 1, 1] as [number, number, number, number], tilesUrl: 'http://tiles/a' };
export const alpha: City = {
  ...{ id: 'alpha', name: { uk: 'Альфа', en: 'Alpha' }, timezone: 'Europe/Kyiv', ...box },
  defaultLanguage: 'uk',
};
export const beta: City = {
  ...{ id: 'beta', name: { uk: 'Бета', en: 'Beta' }, timezone: 'Europe/Kyiv', ...box },
  defaultLanguage: 'en',
};
export const harbour: District = {
  ...{ id: 'harbour', cityId: 'beta', name: { uk: 'Портовий', en: 'Harbour' }, ...box },
};
export const house: GeoObject = {
  ...{ id: '5d1f3f0e-3c7a-4a52-9c1e-2f6b8d7a9e01', cityId: 'beta', districtId: 'harbour' },
  ...{ type: 'BUILDING', status: 'ACTIVE', detail: null, districtName: harbour.name },
  ...{ title: { uk: 'Маяк', en: 'Lighthouse' }, bbox: box.bbox },
};
const street: GeoObject = {
  ...{ ...house, id: '5d1f3f0e-3c7a-4a52-9c1e-2f6b8d7a9e02', type: 'STREET_SEGMENT' },
  title: { uk: 'Набережна', en: 'Quay' },
};
const complaint: PublicComplaint = { ...publicPage, id: 'of-beta', cityId: 'beta' };

export const BETA = '/cities/beta';
export const HARBOUR = `${BETA}/districts/harbour`;
export const HOUSE = `${HARBOUR}?object=${house.id}`;
export const QUAY = `${HARBOUR}?street=${street.id}`;
export const COMPLAINT = '/complaints/of-beta';

export const KEY = 'msrp.locale';
export const answer = <T,>(value: T) => Promise.resolve(value);
export const missing = () => Promise.reject(new ApiError(404, 'NOT_FOUND'));
export const broken = () => Promise.reject(new ApiError(502, 'UPSTREAM_UNAVAILABLE'));
const page = <T,>(items: T[]) => answer({ items, nextCursor: null });

/** A guest in front of two open cities, until a story says something else. */
export const fakeSite = () => ({
  listCities: spyOn(api, 'listCities').mockImplementation(() => answer([beta, alpha])),
  listDistricts: spyOn(api, 'listDistricts').mockImplementation((id) =>
    id === 'beta' ? answer([harbour]) : id === 'alpha' ? answer([]) : missing(),
  ),
  getObject: spyOn(api, 'getObject').mockImplementation(() => answer(house)),
  listNearby: spyOn(api, 'listNearby').mockImplementation(() => answer([])),
  listStreetSegments: spyOn(api, 'listStreetSegments').mockImplementation(() => answer([street])),
  objectHistory: spyOn(api, 'objectHistory').mockImplementation(() => page([])),
  getComplaint: spyOn(api, 'getComplaint').mockImplementation(() => answer(complaint)),
  getMe: spyOn(api, 'getMe').mockImplementation(() => answer<Me | null>(null)),
  getSubscription: spyOn(api, 'getSubscription').mockImplementation(() =>
    answer({ own: false, subscribed: false }),
  ),
  listProviders: spyOn(api, 'listProviders').mockImplementation(() =>
    answer({ google: true, diia: false }),
  ),
  saveLocale: spyOn(api, 'saveLocale').mockImplementation((locale) =>
    answer({ ...resident, locale }),
  ),
  register: spyOn(api, 'register').mockImplementation(() => answer(undefined)),
});
export let fake: ReturnType<typeof fakeSite>;

/** No story leaves a choice for the next one. */
export function startSite() {
  localStorage.removeItem(KEY);
  fake = fakeSite();
  return () => localStorage.removeItem(KEY);
}

/** What a story does beside the page: another address, a later read, another load. */
export let site: {
  readonly go: (to: string) => void;
  readonly readAgain: () => Promise<void>;
  readonly loadAnew: (path: string) => void;
};

/** The labels and the language that the page gives to the map, in place of a drawn one. */
const StandIn = (props: {
  labels: { map: string; zoomIn: string; zoomOut: string };
  locale?: Locale;
}) => (
  <section aria-label={props.labels.map} data-locale={props.locale}>
    {[props.labels.zoomIn, props.labels.zoomOut].map((label) => (
      <button
        key={label}
        type="button"
        aria-label={label}
        style={{ width: 44, height: 44, fontSize: 16 }}
      >
        +
      </button>
    ))}
  </section>
);
const parts = { CityMap: StandIn, DistrictMap: StandIn };

function LoadedSite({ path, loadAnew }: { path: string; loadAnew: (path: string) => void }) {
  const [i18n] = useState(startBrowserI18n);
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 300_000 } } }),
  );
  const [router] = useState(() => createMemoryRouter(routes, { initialEntries: [path] }));
  useEffect(() => {
    // Storybook sets its own language after the first drawing.
    document.documentElement.lang = i18n.language;
    site = {
      go: (to) => void router.navigate(to),
      readAgain: () => client.invalidateQueries({ queryKey: ['cities'] }),
      loadAnew,
    };
  }, [i18n, client, router, loadAnew]);
  return (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <MapParts value={parts}>
          <RouterProvider router={router} />
        </MapParts>
      </QueryClientProvider>
    </I18nextProvider>
  );
}
export function Site({ path }: { path: string }) {
  const [load, setLoad] = useState({ count: 0, path });
  const [loadAnew] = useState(
    () => (next: string) => setLoad(({ count }) => ({ count: count + 1, path: next })),
  );
  return <LoadedSite key={load.count} path={load.path} loadAnew={loadAnew} />;
}

export const textsIn = (locale: Locale) => createI18n(locale).t;
export const headingIs = (name: string) => screen.findByRole('heading', { level: 1, name });
/** The page says it in this language, and `<html lang>` and the switch agree with that. */
export async function expectLanguage(locale: Locale, heading: string) {
  await headingIs(heading);
  await expect(document.documentElement.lang).toBe(locale);
  const shown = screen.getByRole('button', { name: /^(УК|EN) – /, pressed: true });
  await expect(shown).toHaveAttribute('lang', locale);
}
export const choose = async (locale: Locale) =>
  userEvent.click(screen.getByRole('button', { name: locale === 'uk' ? /^УК – / : /^EN – / }));
/** Both answers are here: the page has all that it needs for a switch. */
export const citiesShown = () =>
  waitFor(() =>
    expect(document.querySelectorAll('nav a[href^="/cities/"]').length).toBeGreaterThan(1),
  );
