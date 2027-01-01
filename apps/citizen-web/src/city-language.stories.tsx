import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, within } from 'storybook/test';
import {
  BETA,
  COMPLAINT,
  expectLanguage,
  HARBOUR,
  headingIs,
  HOUSE,
  QUAY,
  Site,
  site,
  startSite,
  textsIn,
} from './site-story-kit.tsx';

/** stage3-city-language ADM-01 NFR-01: whose default language a page is in. */
const meta: Meta<typeof Site> = {
  title: 'Citizen/City language',
  component: Site,
  args: { path: BETA },
  parameters: { ownLanguage: true },
  beforeEach: startSite,
};
export default meta;
type Story = StoryObj<typeof Site>;

const en = textsIn('en');
const uk = textsIn('uk');
const cityHeading = (t: typeof en, name: string, locale: string) =>
  `${name}: ${t('city.districts').toLocaleLowerCase(locale)}`;
const BETA_EN = cityHeading(en, 'Beta', 'en');
const follow = async (name: string) => userEvent.click(await screen.findByRole('link', { name }));

/** AC-01: nobody has chosen a language. Each page is in that of its city. */
export const FollowsTheCity: Story = {
  args: { path: '/' },
  play: async () => {
    await expectLanguage('en', BETA_EN);
    await follow('Harbour');
    await expectLanguage('en', 'Harbour');
    site.go(QUAY);
    await expect(await screen.findByRole('list', { name: en('object.sections') })).toBeVisible();
    await expectLanguage('en', 'Harbour');
    site.go(HOUSE);
    const dialog = within(await screen.findByRole('dialog'));
    await expect(await dialog.findByRole('heading', { name: /Lighthouse/ })).toBeVisible();
    await expect(document.documentElement.lang).toBe('en');
    site.go(HARBOUR);
    await expectLanguage('en', 'Harbour');

    await follow('Alpha');
    await expectLanguage('uk', cityHeading(uk, 'Альфа', 'uk'));
    site.go('/sign-in');
    await expectLanguage('uk', uk('auth.signInTitle'));
    site.go('/cities/alpha');
    await expectLanguage('uk', cityHeading(uk, 'Альфа', 'uk'));
    site.go(COMPLAINT);
    await expectLanguage('en', en('complaint.page'));
    site.go('/cities/alpha');
    await expectLanguage('uk', cityHeading(uk, 'Альфа', 'uk'));
    await follow('Бета');
    await expectLanguage('en', BETA_EN);

    // No city: the language stays as it was shown last.
    site.go('/cities/nowhere');
    await expectLanguage('en', en('state.notFound'));
    site.go('/sign-in');
    await expectLanguage('en', en('auth.signInTitle'));
    site.go('/my-complaints');
    await headingIs(en('complaint.mine'));
    await expect(document.documentElement.lang).toBe('en');
  },
};

/** AC-01: the language that was only shown is not remembered. */
export const SignInLoadedAnew: Story = {
  play: async () => {
    await expectLanguage('en', BETA_EN);
    site.loadAnew('/sign-in');
    await expectLanguage('uk', uk('auth.signInTitle'));
  },
};
