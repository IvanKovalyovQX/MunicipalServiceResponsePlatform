import type { CityRef } from '@msrp/contracts';
import { toLocale } from '@msrp/i18n';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, waitFor, within } from 'storybook/test';
import { adminOf, ALPHA, BETA, DISABLED, LONG, off, on, serves } from './disabled-city-kit.ts';
import { main, Portal } from './portal-story-kit.tsx';
import { factOf, SIZES, texts } from './story-kit.tsx';

/** stage3-disabled-city AC-04: where the city of a person is named. */
const meta: Meta<typeof Portal> = {
  title: 'Portal/Disabled city: names',
  component: Portal,
};
export default meta;
type Story = StoryObj<typeof Portal>;

const PATIENCE = { timeout: 8000 };
const shows = (path: string, city: CityRef, wanted: { uk: string; en: string }): Story => ({
  args: { path },
  beforeEach: serves(adminOf(city), city),
  play: async ({ globals }) => {
    const t = texts(globals);
    const name = wanted[toLocale(String(globals.locale))];
    // The frame is another one while it is not known who is signed in.
    await waitFor(
      () => expect(within(screen.getByRole('banner')).getByText(name)).toBeVisible(),
      PATIENCE,
    );
    const cityOf = (element: Element) => factOf(element, t('portal.field.city'))?.textContent;
    if (path === '/') {
      await waitFor(() => expect(cityOf(screen.getByRole('main'))).toBe(name));
    } else {
      const cards = await screen.findAllByRole('article', undefined, PATIENCE);
      const named = cards.map(cityOf).filter((text) => text !== undefined);
      await expect(named.length).toBeGreaterThan(0);
      await expect(new Set(named)).toEqual(new Set([name]));
    }
    await expect(screen.getByRole('main')).not.toHaveTextContent(/immediately|негайно/i);
    if (path !== '/requests') return;
    // 21:30 UTC is 06:30 of the next day in Tokyo and 23:30 in Kyiv.
    const [card] = main().getAllByRole('article');
    await expect(factOf(card!, t('portal.field.requestedAt'))).toHaveTextContent(
      city.timezone === 'Asia/Tokyo' ? /0?6:30/ : /23:30|11:30\sPM/,
    );
  },
});

const beta = off(BETA);
export const FirstPage = shows('/', beta, DISABLED);
export const Accounts = shows('/staff', beta, DISABLED);
export const Requests = shows('/requests', beta, DISABLED);

/** Enabled, but not on the public list: it has no map yet. */
export const WithoutMapFirstPage = shows('/', on(ALPHA), ALPHA.name);
export const WithoutMapAccounts = shows('/staff', on(BETA), BETA.name);
export const WithoutMapRequests = shows('/requests', on(BETA), BETA.name);

/** AC-NFR-03 */
const long = { uk: `${LONG.uk} (вимкнене)`, en: `${LONG.en} (disabled)` };
const longCity = off({ ...BETA, name: LONG });
const everySize = { header: true, forced: true, windows: SIZES };
export const LongFirstPage: Story = { ...shows('/', longCity, long), parameters: everySize };
export const LongAccounts: Story = { ...shows('/staff', longCity, long), parameters: everySize };
export const LongRequests: Story = { ...shows('/requests', longCity, long), parameters: everySize };
