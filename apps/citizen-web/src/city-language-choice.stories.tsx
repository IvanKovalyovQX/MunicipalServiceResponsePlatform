import type { Meta, StoryObj } from '@storybook/react-vite';
import type { City, Locale } from '@msrp/contracts';
import { expect, screen, userEvent, waitFor } from 'storybook/test';
import {
  alpha,
  answer,
  beta,
  BETA,
  choose,
  citiesShown,
  COMPLAINT,
  expectLanguage,
  fake,
  headingIs,
  KEY,
  Site,
  site,
  startSite,
  textsIn,
} from './site-story-kit.tsx';
import { resident } from './story-kit.tsx';

/** stage3-city-language NFR-01 NOT-08: what is a choice, and where it goes. */
const meta: Meta<typeof Site> = {
  title: 'Citizen/City language/Choice',
  component: Site,
  args: { path: BETA },
  parameters: { ownLanguage: true },
  beforeEach: startSite,
};
export default meta;
type Story = StoryObj<typeof Site>;

const headings = {
  uk: { alpha: 'Альфа: райони', beta: 'Бета: райони' },
  en: { alpha: 'Alpha: districts', beta: 'Beta: districts' },
} as const;
const stored = () => localStorage.getItem(KEY);
/** Somebody whose account says Ukrainian. */
const signedIn = () => {
  const end = startSite();
  fake.getMe.mockImplementation(() => answer(resident));
  return end;
};
const expectSignedIn = (locale: Locale) =>
  screen.findByRole('link', { name: textsIn(locale)('complaint.mine') });

/** AC-02 */
export const NothingSavedOnItsOwn: Story = {
  beforeEach: signedIn,
  play: async () => {
    await expectSignedIn('en');
    await expectLanguage('en', headings.en.beta);
    site.go('/cities/alpha');
    await expectLanguage('uk', headings.uk.alpha);
    await expect(stored()).toBeNull();
    await expect(fake.saveLocale).not.toHaveBeenCalled();
  },
};
/** AC-02: the button that is pressed already. */
export const ClickOnShownLanguage: Story = {
  beforeEach: signedIn,
  play: async () => {
    await expectSignedIn('en');
    await expectLanguage('en', headings.en.beta);
    await choose('en');
    await expect(stored()).toBe('en');
    await waitFor(() => expect(fake.saveLocale.mock.calls).toEqual([['en']]));
    site.go('/cities/alpha');
    await expectLanguage('en', headings.en.alpha);
  },
};
/** AC-02 */
export const ClickOnOtherThenReload: Story = {
  beforeEach: signedIn,
  play: async () => {
    await expectSignedIn('en');
    await expectLanguage('en', headings.en.beta);
    await choose('uk');
    await expectLanguage('uk', headings.uk.beta);
    await expect(stored()).toBe('uk');
    await waitFor(() => expect(fake.saveLocale.mock.calls).toEqual([['uk']]));
    site.loadAnew(BETA);
    await waitFor(() => expect(fake.listCities).toHaveBeenCalledTimes(2));
    await citiesShown();
    await expectLanguage('uk', headings.uk.beta);
  },
};

/** AC-02 AC-NFR-01: every city and the complaint page in the choice. */
const chosen = (locale: Locale): Story => ({
  beforeEach: () => {
    const end = startSite();
    localStorage.setItem(KEY, locale);
    return end;
  },
  play: async () => {
    await citiesShown();
    await expectLanguage(locale, headings[locale].beta);
    site.go(COMPLAINT);
    await expectLanguage(locale, textsIn(locale)('complaint.page'));
    site.go('/cities/alpha');
    await expectLanguage(locale, headings[locale].alpha);
    site.go(BETA);
    await expectLanguage(locale, headings[locale].beta);
    await expect(stored()).toBe(locale);
  },
});
export const StoredUk = chosen('uk');
export const StoredEn = chosen('en');

/** AC-02: the choice is made while the cities are still on their way. */
const meanwhile = (city: City, choice: Locale): Story => {
  let cities: PromiseWithResolvers<City[]>;
  return {
    args: { path: `/cities/${city.id}` },
    beforeEach: () => {
      const end = startSite();
      cities = Promise.withResolvers();
      fake.listCities.mockImplementation(() => cities.promise);
      return end;
    },
    play: async () => {
      await waitFor(() => expect(fake.listCities).toHaveBeenCalledOnce());
      await expect(document.documentElement.lang).toBe('uk');
      localStorage.setItem(KEY, choice);
      cities.resolve([beta, alpha]);
      const id = city.id === 'beta' ? 'beta' : 'alpha';
      await expectLanguage(choice, headings[choice][id]);
    },
  };
};
export const StoredByAnotherTab = meanwhile(beta, 'uk');
export const StoredEnByAnotherTab = meanwhile(alpha, 'en');

/** AC-02: what is not a language is no choice. */
export const StoredRubbish: Story = {
  beforeEach: () => {
    const end = startSite();
    localStorage.setItem(KEY, 'de');
    return end;
  },
  play: () => expectLanguage('en', headings.en.beta),
};

const google = (locale: Locale) =>
  screen.findByRole('link', { name: textsIn(locale)('auth.google') });
const sent = (link: HTMLElement) =>
  new URL(link.getAttribute('href') ?? '', location.origin).searchParams.get('locale');

/** AC-03 AUTH-01: the form stays in the language shown, and the account gets the choice. */
const registers = (choice?: Locale): Story => {
  const shown = choice ?? 'en';
  return {
    beforeEach: () => {
      const end = startSite();
      if (choice) localStorage.setItem(KEY, choice);
      return end;
    },
    play: async () => {
      const t = textsIn(shown);
      await expectLanguage(shown, headings[shown].beta);
      site.go('/sign-in');
      await expectLanguage(shown, t('auth.signInTitle'));
      await expect(sent(await google(shown))).toBe(choice ?? 'uk');
      site.go('/register');
      await expectLanguage(shown, t('register.title'));
      await userEvent.type(screen.getByLabelText(t('field.email')), 'olena@example.test');
      await userEvent.type(screen.getByLabelText(t('field.password')), 'Sunny-Harbor-2026{Enter}');
      await headingIs(t('confirm.checkTitle'));
      await expect(fake.register).toHaveBeenCalledOnce();
      await expect(fake.register.mock.lastCall?.[0]).toMatchObject({ locale: choice ?? 'uk' });
      await expect(document.documentElement.lang).toBe(shown);
      await expect(stored()).toBe(choice ?? null);
    },
  };
};
export const RegisterWithNoChoice = registers();
export const RegisterWithEn = registers('en');
export const RegisterWithUk = registers('uk');

/** AC-03: the link follows a click that changes nothing else on the page. */
export const GoogleAfterClickOnShownEn: Story = {
  play: async () => {
    await expectLanguage('en', headings.en.beta);
    site.go('/sign-in');
    await expect(sent(await google('en'))).toBe('uk');
    await choose('en');
    await waitFor(async () => expect(sent(await google('en'))).toBe('en'));
  },
};
