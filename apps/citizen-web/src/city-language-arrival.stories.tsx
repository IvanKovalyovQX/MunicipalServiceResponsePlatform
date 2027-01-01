import type { City } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor } from 'storybook/test';
import {
  alpha,
  answer,
  beta,
  BETA,
  broken,
  COMPLAINT,
  expectLanguage,
  fake,
  HARBOUR,
  Site,
  site,
  startSite,
  textsIn,
} from './site-story-kit.tsx';
import { COMPUTER, PHONE } from './story-kit.tsx';

/** stage3-city-language AC-04 NFR-01 NFR-03: the cities arrive after the page is drawn. */
const meta: Meta<typeof Site> = {
  title: 'Citizen/City language/Arrival',
  component: Site,
  args: { path: BETA },
  parameters: { ownLanguage: true },
  beforeEach: startSite,
};
export default meta;
type Story = StoryObj<typeof Site>;

let cities: PromiseWithResolvers<City[]>;
const late = () => {
  const end = startSite();
  cities = Promise.withResolvers();
  fake.listCities.mockImplementation(() => cities.promise);
  return end;
};
const en = textsIn('en');
const uk = textsIn('uk');
const labels = () =>
  [screen.getByRole('region'), ...screen.getByRole('region').children].map((it) => it.ariaLabel);
const labelsIn = (t: typeof en) => [t('district.map'), t('map.zoomIn'), t('map.zoomOut')];

const whileTyping = (size: typeof PHONE | typeof COMPUTER): Story => ({
  args: { path: HARBOUR },
  parameters: size,
  beforeEach: late,
  play: async () => {
    await expectLanguage('uk', 'Портовий');
    await expect(labels()).toEqual(labelsIn(uk));
    await expect(document.title).toBe(`Портовий – ${uk('app.name')}`);
    const field = screen.getByRole('textbox');
    await userEvent.type(field, '12');
    await expect(fake.listCities).toHaveBeenCalledOnce();
    await expect(document.documentElement.lang).toBe('uk');

    cities.resolve([beta, alpha]);
    await expectLanguage('en', 'Harbour');
    await expect(labels()).toEqual(labelsIn(en));
    await waitFor(() => expect(document.title).toBe(`Harbour – ${en('app.name')}`));
    await expect(screen.getByText(en('objects.building'))).toBeVisible();
    await expect(screen.getByRole('textbox')).toBe(field);
    await expect(field).toHaveValue('12');
    await expect(field).toHaveFocus();
    await userEvent.type(field, '3');
    await expect(field).toHaveValue('123');
  },
});
export const ListArrivesWhileTyping = whileTyping(COMPUTER);
export const ListArrivesWhileTypingOnPhone = whileTyping(PHONE);

/** AC-01: a shared link, opened in a browser that knows nothing yet. */
export const ComplaintLoadedAnew: Story = {
  args: { path: COMPLAINT },
  beforeEach: late,
  play: async () => {
    await expect(await screen.findByText(uk('complaint.joinGuest'))).toBeVisible();
    await expectLanguage('uk', uk('complaint.page'));
    await waitFor(() => expect(fake.listCities).toHaveBeenCalledOnce());
    cities.resolve([beta, alpha]);
    await expectLanguage('en', en('complaint.page'));
    await expect(screen.getByText(en('complaint.joinGuest'))).toBeVisible();
  },
};

/** O-5: a change by an admin reaches a person who loads the page again. */
export const LaterReadSwitchesNothing: Story = {
  play: async () => {
    await expectLanguage('en', 'Beta: districts');
    const renamed = { uk: 'Гамма', en: 'Gamma' };
    fake.listCities.mockImplementation(() =>
      answer([{ ...beta, name: renamed, defaultLanguage: 'uk' }, alpha]),
    );
    await site.readAgain();
    // The later answer is used: only the language stays.
    await expectLanguage('en', 'Gamma: districts');
    site.go('/cities/alpha');
    await expectLanguage('uk', 'Альфа: райони');
    site.go(BETA);
    await expectLanguage('en', 'Gamma: districts');
    site.loadAnew(BETA);
    await expectLanguage('uk', 'Гамма: райони');
  },
};

/** The district is there, and its map stays. */
const without = (beforeEach: Story['beforeEach']): Story => ({
  args: { path: HARBOUR },
  beforeEach,
  play: async () => {
    await expectLanguage('uk', 'Портовий');
    await waitFor(() => expect(fake.listCities).toHaveBeenCalledOnce());
    // A turn for the answer, if there is one.
    await new Promise((done) => setTimeout(done));
    await expectLanguage('uk', 'Портовий');
    await expect(labels()).toEqual(labelsIn(uk));
  },
});
export const ListLoading = without(late);
export const ListFailed = without(() => {
  const end = startSite();
  fake.listCities.mockImplementation(broken);
  return end;
});
