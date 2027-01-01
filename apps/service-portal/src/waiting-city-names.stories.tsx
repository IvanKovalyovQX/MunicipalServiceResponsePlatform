import { toLocale } from '@msrp/i18n';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, waitFor, within } from 'storybook/test';
import { ALPHA, DISABLED, LONG } from './disabled-city-kit.ts';
import { Portal } from './portal-story-kit.tsx';
import { factOf, SIZES, texts } from './story-kit.tsx';
import { adminOfWaiting, GAMMA, servesWaiting, WAITING, WITHOUT_MAP } from './waiting-city-kit.ts';

/** stage3-new-city-staff AC-09 D-04: a city that was never opened is not called disabled. */
const meta: Meta<typeof Portal> = {
  title: 'Portal/Waiting city: names',
  component: Portal,
};
export default meta;
type Story = StoryObj<typeof Portal>;

const PATIENCE = { timeout: 8000 };
const LONG_CITY = { ...GAMMA, name: LONG };
const LONG_WAITING = { uk: `${LONG.uk} (ще не відкрите)`, en: `${LONG.en} (not open yet)` };

const shows = (path: string, city = GAMMA, wanted = WAITING): Story => ({
  args: { path },
  beforeEach: servesWaiting(adminOfWaiting(city), city),
  play: async ({ globals }) => {
    const t = texts(globals);
    const name = wanted[toLocale(String(globals.locale))];
    await waitFor(
      () => expect(within(screen.getByRole('banner')).getByText(name)).toBeVisible(),
      PATIENCE,
    );
    const cityOf = (element: Element) => factOf(element, t('portal.field.city'))?.textContent;
    if (path === '/') {
      await waitFor(() => expect(cityOf(screen.getByRole('main'))).toBe(name));
      return;
    }
    const cards = await screen.findAllByRole('article', undefined, PATIENCE);
    const named = cards.map(cityOf).filter((text) => text !== undefined);
    await expect(named.length).toBeGreaterThan(0);
    await expect(new Set(named)).toEqual(new Set([name]));
  },
});
export const FirstPage = shows('/');
export const Accounts = shows('/staff');
export const Requests = shows('/requests');

/** AC-NFR-01 */
const everySize = { header: true, forced: true, windows: SIZES };
const longName = (path: string): Story => ({
  ...shows(path, LONG_CITY, LONG_WAITING),
  parameters: everySize,
});
export const LongFirstPage = longName('/');
export const LongAccounts = longName('/staff');

/** Where a platform admin looks into a city, every one is there with its own state. */
const chooses = (path: string, label: 'statistics.city' | 'queue.filter.city'): Story => ({
  args: { path },
  beforeEach: servesWaiting(),
  play: async ({ globals }) => {
    const locale = toLocale(String(globals.locale));
    const field = await screen.findByRole<HTMLSelectElement>(
      'combobox',
      { name: texts(globals)(label) },
      PATIENCE,
    );
    await waitFor(() =>
      expect(new Set([...field.options].slice(1).map(({ text }) => text))).toEqual(
        new Set(
          [ALPHA, { name: DISABLED }, { name: WAITING }, { name: WITHOUT_MAP }].map(
            ({ name }) => name[locale],
          ),
        ),
      ),
    );
  },
});
export const InStatistics = chooses('/statistics', 'statistics.city');
export const InComplaints = chooses('/complaints', 'queue.filter.city');
