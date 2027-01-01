import type { City } from '@msrp/contracts';
import { toLocale } from '@msrp/i18n';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor } from 'storybook/test';
import {
  alpha,
  answer,
  broken,
  fake,
  HARBOUR,
  headingIs,
  HOUSE,
  KEY,
  missing,
  Site,
  startSite,
} from './site-story-kit.tsx';
import { texts } from './story-kit.tsx';

/** stage3-city-language AC-05 ADM-01: what residents read while the cities are not there. */
const meta: Meta<typeof Site> = {
  title: 'Citizen/No city',
  component: Site,
  args: { path: '/' },
  parameters: { ownLanguage: true },
  beforeEach: startSite,
};
export default meta;
type Story = StoryObj<typeof Site>;

type Globals = Record<string, unknown>;
type Cities = () => Promise<City[]>;
/** The districts of a closed or unknown city are not found, and they answer first. */
const start =
  (cities: Cities) =>
  ({ globals }: { globals: Globals }) => {
    const end = startSite();
    localStorage.setItem(KEY, toLocale(String(globals.locale)));
    fake.listCities.mockImplementation(cities);
    fake.listDistricts.mockImplementation(missing);
    return end;
  };
const PLACES = { home: '/', city: '/cities/beta', district: HARBOUR, object: HOUSE } as const;
type Place = keyof typeof PLACES;
const at = (place: Place, cities: Cities, play: Story['play']): Story => ({
  ...{ args: { path: PLACES[place] }, beforeEach: start(cities), play },
});

const neverSaid = async (globals: Globals) => {
  const t = texts(globals);
  for (const key of ['state.empty', 'state.notFound'] as const) {
    await expect(screen.queryByText(t(key))).toBeNull();
  }
  await expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
};
const districtsAnswered = (place: Place) =>
  place === 'home'
    ? Promise.resolve()
    : waitFor(() => expect(fake.listDistricts.mock.settledResults[0]?.type).toBe('rejected'));

const loading = (place: Place) =>
  at(
    place,
    () => new Promise(() => undefined),
    async ({ globals }) => {
      await districtsAnswered(place);
      await expect(await screen.findByText(texts(globals)('state.loading'))).toBeVisible();
      await neverSaid(globals);
    },
  );
export const LoadingHome = loading('home');
export const LoadingCity = loading('city');
/** Although its districts are not found already. */
export const LoadingDistrict = loading('district');

const failed = (place: Place, cities: Cities = broken) =>
  at(place, cities, async ({ globals }) => {
    const t = texts(globals);
    const retry = await screen.findByRole('button', { name: t('state.retry') });
    await expect(screen.getByRole('alert')).toHaveTextContent(t('state.error'));
    await neverSaid(globals);
    fake.listCities.mockImplementation(() => answer([]));
    await userEvent.click(retry);
    await headingIs(t('state.empty'));
  });
export const FailedHome = failed('home');
export const FailedCity = failed('city');
export const FailedDistrict = failed('district');
/** Whatever the refusal is. */
export const NotFoundList = failed('city', missing);

const empty = (place: Place) =>
  at(
    place,
    () => answer([]),
    async ({ globals, canvasElement }) => {
      const t = texts(globals);
      const text = {
        uk: 'Зараз немає жодного міста, відкритого для звернень.',
        en: 'No city is open for complaints at the moment.',
      }[toLocale(String(globals.locale))];
      const heading = await headingIs(text);
      await districtsAnswered(place);
      await expect(screen.getAllByRole('heading', { level: 1 })).toEqual([heading]);
      await expect(screen.queryByText(t('state.notFound'))).toBeNull();
      await expect(screen.queryByRole('search')).toBeNull();
      await expect(document.title).toBe(t('app.name'));
      if (place === 'object') {
        await expect(fake.getObject).toHaveBeenCalled();
        await expect(canvasElement.querySelector('dialog')).toBeNull();
      }
    },
  );
export const EmptyHome = empty('home');
export const EmptyCity = empty('city');
export const EmptyDistrict = empty('district');
export const EmptyObject = empty('object');

const others = (place: Place) =>
  at(
    place,
    () => answer([alpha]),
    async ({ globals }) => {
      const t = texts(globals);
      await headingIs(t('state.notFound'));
      await expect(screen.queryByText(t('state.empty'))).toBeNull();
    },
  );
export const OtherCitiesAtCity = others('city');
export const OtherCitiesAtDistrict = others('district');
export const OtherCitiesAtHome: Story = {
  args: { path: '/' },
  play: async () => {
    await headingIs('Beta: districts');
  },
};

/** AC-NFR-01: as after any other move to a page. */
export const EmptyAfterAMove: Story = {
  args: { path: '/sign-in' },
  beforeEach: (context) => {
    const end = start(() => answer([]))(context);
    // The focus follows a person, not a redirect.
    Object.defineProperty(navigator, 'userActivation', {
      ...{ configurable: true, value: { hasBeenActive: true, isActive: true } },
    });
    return () => {
      Reflect.deleteProperty(navigator, 'userActivation');
      end();
    };
  },
  play: async ({ globals }) => {
    const t = texts(globals);
    await headingIs(t('auth.signInTitle'));
    await userEvent.click(screen.getByRole('link', { name: t('app.name') }));
    const heading = await headingIs(t('state.empty'));
    await waitFor(() => expect(heading).toHaveFocus());
  },
};
