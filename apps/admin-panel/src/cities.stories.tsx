import type { AdminCity } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { fakeCities, open } from './cities-story-kit.tsx';
import { CitiesPage } from './cities.tsx';
import {
  adminCityA,
  adminCityB,
  expectHelp,
  expectNothingListed,
  failsWith,
  fairTown,
  inPanel,
  longName,
  never,
  person,
  SIZES,
} from './story-kit.tsx';

/** stage3-cities AC-02 AC-11: the page has the help link of the header only. */
const meta: Meta<typeof CitiesPage> = {
  title: 'Admin/Cities',
  component: CitiesPage,
  decorators: [inPanel],
  parameters: { help: 'header', header: true, forced: true, windows: SIZES },
  afterEach: expectHelp,
  args: { person, api: fakeCities() },
};
export default meta;
type Story = StoryObj<typeof CitiesPage>;

const withMap = (city: AdminCity) => ({ ...city, hasMap: true });
/** AC-02 ADM-01 */
export const Several: Story = {
  args: { api: fakeCities([adminCityA, adminCityB, fairTown].map(withMap)) },
  play: async (context) => {
    const { t, canvas, locale, names, row } = open(context);
    const ordered =
      locale === 'en' ? [fairTown, adminCityB, adminCityA] : [adminCityB, adminCityA, fairTown];
    await expect(await names()).toEqual(ordered.map(({ name }) => name[locale]));
    await expect(canvas.getAllByRole('columnheader').map(({ textContent }) => textContent)).toEqual(
      [
        ...[t('admin.cityEdit.city'), t('admin.status'), t('admin.cityEdit.timezone')],
        ...[t('admin.cityLanguage.label'), t('table.actions')],
      ],
    );
    const states = { uk: ['Увімкнене', 'Вимкнене'], en: ['Enabled', 'Disabled'] }[locale];
    for (const city of ordered) {
      const entry = within(await row(city));
      await expect(entry.getByText(states[city.enabled ? 0 : 1]!)).toBeVisible();
      await expect(entry.getByText(city.timezone)).toBeVisible();
      // stage3-city-language AC-08
      const language = entry.getByText(city.defaultLanguage === 'en' ? 'English' : 'Українська');
      await expect(language).toBeVisible();
      await expect(language).toHaveAttribute('lang', city.defaultLanguage);
      // stage3-map-prepare AC-10: also of a disabled city.
      const map = entry.getByRole('link', {
        name: `${t('admin.mapUpdate.link')}: ${city.name[locale]}`,
      });
      await expect(map).toHaveTextContent(t('admin.mapUpdate.link'));
      await expect(map).toHaveAttribute('href', `/cities/${city.id}/map-update`);
      // stage3-boundary-page AC-01: a city with a map, enabled or not.
      const borders = entry.getByRole('link', {
        name: `${t('admin.boundary.link')}: ${city.name[locale]}`,
      });
      await expect(borders).toHaveTextContent(t('admin.boundary.link'));
      const buttons = entry.getAllByRole('button');
      await expect(buttons.map((it) => it.getAttribute('aria-label') ?? it.textContent)).toEqual(
        [t('admin.edit'), t(city.enabled ? 'admin.disable' : 'admin.enable')].map(
          (text) => `${text}: ${city.name[locale]}`,
        ),
      );
    }
    const links = within(canvas.getByRole('main')).getAllByRole('link');
    await expect(links.map((link) => link.getAttribute('href'))).toEqual(
      ordered.flatMap(({ enabled, id }) => [
        ...(enabled ? [`/cities/${id}`] : []),
        `/cities/${id}/map-update`,
        `/cities/${id}/district-boundaries`,
      ]),
    );
    for (const link of links) {
      await expect(link.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    }
  },
};
export const Loading: Story = {
  args: { api: fakeCities([], { listAdminCities: never }) },
  play: async (context) => {
    const { t, canvas } = open(context);
    await expect(await canvas.findByText(t('common.loading'))).toBeVisible();
    await expectNothingListed(context.canvasElement);
  },
};
export const None: Story = {
  args: { api: fakeCities([]) },
  play: async (context) => {
    const { t, canvas } = open(context);
    await expect(await canvas.findByText(t('admin.noCities'))).toBeVisible();
    await expectNothingListed(context.canvasElement);
  },
};
const down = { isDown: true };
export const Failed: Story = {
  args: {
    api: fakeCities([], {
      listAdminCities: () =>
        down.isDown ? failsWith(502, 'UPSTREAM_UNAVAILABLE')() : Promise.resolve([adminCityA]),
    }),
  },
  beforeEach: () => {
    down.isDown = true;
  },
  play: async (context) => {
    const { t, canvas, locale, names } = open(context);
    const retry = await canvas.findByRole('button', { name: t('state.retry') });
    await expect(canvas.getByRole('alert')).toHaveTextContent(t('problem.temporary'));
    await expectNothingListed(context.canvasElement);
    down.isDown = false;
    await userEvent.click(retry);
    await expect(await names()).toEqual([adminCityA.name[locale]]);
  },
};
/** AC-NFR-01 */
export const LongNames: Story = {
  args: {
    api: fakeCities([
      { ...adminCityA, name: longName },
      { ...fairTown, name: longName },
    ]),
  },
  play: async (context) => {
    await expect(await open(context).names()).toHaveLength(2);
  },
};
/** AC-NFR-01: every link and button is reached, in the order in which it stands. */
export const Keyboard: Story = {
  args: { api: fakeCities([adminCityB, adminCityA].map(withMap)) },
  parameters: {
    focusAt: [
      [360, 800],
      [1280, 800],
    ],
  },
  play: async (context) => {
    const { t, canvas, button, row, locale } = open(context);
    const first = within(await row(adminCityB));
    first.getByRole('link', { name: adminCityB.name[locale] }).focus();
    await userEvent.tab();
    await expect(await button('edit', adminCityB)).toHaveFocus();
    await userEvent.tab();
    await expect(await button('disable', adminCityB)).toHaveFocus();
    await userEvent.tab();
    await expect(first.getByText(t('admin.mapUpdate.link'))).toHaveFocus();
    await userEvent.tab();
    await expect(first.getByText(t('admin.boundary.link'))).toHaveFocus();
    await userEvent.tab();
    await expect(canvas.getByRole('link', { name: adminCityA.name[locale] })).toHaveFocus();
  },
};
