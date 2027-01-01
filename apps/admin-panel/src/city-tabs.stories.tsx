import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { expect, screen, spyOn, userEvent, waitFor, within } from 'storybook/test';
import { panelRoutes } from './routes.tsx';
import { api, queryClient } from './session.ts';
import {
  admin,
  adminCityA,
  adminCityB,
  answerAs,
  cityA,
  cityB,
  east,
  initialSettings,
  longName,
  road,
  roads,
  route,
  routed,
  SIZES,
  texts,
  west,
} from './story-kit.tsx';

type Router = ReturnType<typeof createMemoryRouter>;
let router: Router;
function Panel({ path }: { path: string }) {
  const [own] = useState(
    () => (router = createMemoryRouter(panelRoutes, { initialEntries: [path] })),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={own} />
    </QueryClientProvider>
  );
}
const HOME = `/cities/${cityA.id}`;
const signedIn = () => {
  const restore = answerAs(admin);
  spyOn(api, 'listCities').mockResolvedValue([cityA, cityB]);
  spyOn(api, 'listAdminCities').mockResolvedValue([adminCityA, adminCityB]);
  // The focus follows a person, not a redirect.
  Object.defineProperty(navigator, 'userActivation', {
    configurable: true,
    value: { hasBeenActive: true, isActive: true },
  });
  return () => {
    Reflect.deleteProperty(navigator, 'userActivation');
    restore();
  };
};

/** stage1-look-admin: the pages of a city as tabs, which stay links with addresses. */
const meta: Meta<typeof Panel> = {
  title: 'Admin/City tabs',
  component: Panel,
  args: { path: HOME },
  beforeEach: signedIn,
  parameters: { header: true, forced: true },
};
export default meta;
type Story = StoryObj<typeof Panel>;
type Globals = Record<string, unknown>;

const TABS = [
  { link: 'admin.departments.categoriesLink', title: 'admin.title', end: '' },
  { link: 'admin.departments.link', title: 'admin.departments.title', end: '/departments' },
  { link: 'admin.routes.link', title: 'admin.routes.title', end: '/routes' },
  { link: 'admin.settings.link', title: 'admin.settings.title', end: '/settings' },
  { link: 'admin.reasons.link', title: 'admin.reasons.title', end: '/rejection-reasons' },
  { link: 'admin.thresholds.link', title: 'admin.thresholds.title', end: '/overdue-thresholds' },
] as const;
const nameOf = (globals: Globals, city = cityA) => city.name[globals.locale === 'en' ? 'en' : 'uk'];
const tabs = (globals: Globals) =>
  within(screen.getByRole('navigation', { name: nameOf(globals) })).getAllByRole('link');
const heading = (name: string) => screen.findByRole('heading', { level: 1, name });
const boxOf = (element: Element) => element.getBoundingClientRect();

/** Only the tab of this page is bold, has a line and is the current one. */
async function expectCurrent(globals: Globals, present: number) {
  const t = texts(globals);
  const all = tabs(globals);
  await expect(all.map(({ textContent }) => textContent)).toEqual(TABS.map(({ link }) => t(link)));
  for (const [index, tab] of all.entries()) {
    const isCurrent = index === present;
    const { fontWeight, borderBottomWidth, borderBottomColor } = getComputedStyle(tab);
    await expect(tab.getAttribute('aria-current')).toBe(isCurrent ? 'page' : null);
    await expect(Number(fontWeight) >= 700).toBe(isCurrent);
    await expect(borderBottomWidth).toBe('3px');
    await expect(borderBottomColor).toBe(isCurrent ? 'rgb(11, 92, 102)' : 'rgba(0, 0, 0, 0)');
    const { left, right, height } = boxOf(tab);
    await expect(height).toBeGreaterThanOrEqual(44);
    await expect(left).toBeGreaterThanOrEqual(0);
    await expect(right).toBeLessThanOrEqual(innerWidth);
  }
  const lines = new Set(all.map((tab) => boxOf(tab).top)).size;
  if (innerWidth >= 1024) await expect(lines).toBe(1);
  if (innerWidth <= 360) await expect(lines).toBeGreaterThan(1);
  await expect(screen.queryByRole('tab')).toBeNull();
  await expect(screen.getAllByRole('navigation')).toHaveLength(1);
  await expect(document.querySelector('aside')).toBeNull();
  const back = screen.getByRole('link', { name: t('admin.allCities') });
  await expect(boxOf(back).height).toBeGreaterThanOrEqual(44);
  await expect(boxOf(back).bottom).toBeLessThanOrEqual(boxOf(all[0]!).top + 1);
}

const walk = (width: number, height: number, more: object = {}): Story => ({
  parameters: { windowSize: { width, height }, ...more },
  play: async ({ globals }) => {
    const t = texts(globals);
    const city = nameOf(globals);
    await heading(t('admin.title', { city }));
    await expectCurrent(globals, 0);
    await expect(boxOf(screen.getByRole('main')).width).toBeLessThanOrEqual(960);
    for (const index of [1, 2, 3, 4, 5, 0]) {
      const { title, end } = TABS[index]!;
      await userEvent.click(tabs(globals)[index]!);
      const opened = await heading(t(title, { city }));
      await waitFor(() => expect(opened).toHaveFocus());
      await expect(router.state.location.pathname).toBe(HOME + end);
      await expect(document.title).toBe(`${t(title, { city })} – ${t('admin.name')}`);
      await expectCurrent(globals, index);
    }
    await router.navigate(-1);
    await heading(t('admin.thresholds.title', { city }));
    await expectCurrent(globals, 5);
    await userEvent.click(screen.getByRole('link', { name: t('admin.allCities') }));
    await heading(t('cities'));
    await expect(router.state.location.pathname).toBe('/');
    await router.navigate(-1);
    await heading(t('admin.thresholds.title', { city }));
  },
});
/** AC-01 ADM-06 D-05 */
export const Tabs1280 = walk(1280, 800, { windows: SIZES });
export const Tabs1024 = walk(1024, 768, { axeAt: [1024] });
export const Tabs1920 = walk(1920, 1080);
/** AC-02 */
export const Tabs360 = walk(360, 640);
export const Tabs1023 = walk(1023, 768);

/** AC-01 AC-04: the open tab keeps what is typed; another city starts with nothing of this one. */
export const TypedValue: Story = {
  args: { path: `${HOME}/settings` },
  play: async ({ globals }) => {
    const t = texts(globals);
    const field = () => screen.findByRole('textbox', { name: t('admin.settings.resolutionHours') });
    await userEvent.type(await field(), '9');
    await expect(await field()).toHaveValue('149');
    await userEvent.click(tabs(globals)[3]!);
    await expect(await field()).toHaveValue('149');
    await router.navigate(`/cities/${cityB.id}/settings`);
    await heading(t('admin.settings.title', { city: nameOf(globals, cityB) }));
    await expect(await field()).toHaveValue('14');
    await router.navigate(-1);
    await heading(t('admin.settings.title', { city: nameOf(globals) }));
    await expect(await field()).toHaveValue('14');
  },
};

/** stage2-overdue-threshold AC-08: through both steps to the page that was asked for. */
export const ThresholdsAfterSignIn: Story = {
  args: { path: `${HOME}/overdue-thresholds` },
  beforeEach: () => {
    const restore = answerAs(null);
    const signIn = spyOn(api, 'signIn').mockResolvedValue({ next: 'VERIFY' });
    return () => {
      signIn.mockRestore();
      restore();
    };
  },
  play: async ({ globals }) => {
    const t = texts(globals);
    await userEvent.type(await screen.findByLabelText(t('field.email')), 'pl@example.test');
    await userEvent.type(screen.getByLabelText(t('field.password')), 'some password{Enter}');
    await userEvent.type(await screen.findByLabelText(t('portal.setup.code')), '123456{Enter}');
    await heading(t('admin.thresholds.title', { city: nameOf(globals) }));
    await expect(router.state.location.pathname).toBe(`${HOME}/overdue-thresholds`);
    const values = await screen.findAllByText(t('admin.thresholds.value', { percent: 20 }));
    await expect(values.length).toBeGreaterThan(0);
  },
};

/** AC-01: a filter, a message and a window of one city do not come along to another. */
export const RoutesOfAnotherCity: Story = {
  args: { path: `${HOME}/routes` },
  beforeEach: () => {
    const restore = signedIn();
    spyOn(api, 'listRouting').mockResolvedValue([
      routed(roads, [route(west, road), route(east, null)]),
    ]);
    const change = spyOn(api, 'changeRoute').mockResolvedValue(route(west, road));
    return () => {
      change.mockRestore();
      restore();
    };
  },
  play: async ({ globals }) => {
    const t = texts(globals);
    const locale = globals.locale === 'en' ? 'en' : 'uk';
    const main = () => within(screen.getByRole('main'));
    const filter = () => main().findByRole('checkbox', { name: t('admin.routes.onlyMissing') });
    const message = () =>
      main().queryByText(
        t('admin.routes.saved', { category: roads.name[locale], district: west.name[locale] }),
      );
    const change = (district: typeof west) =>
      main().findByRole('button', {
        name: `${t('admin.routes.change')}: ${roads.name[locale]}, ${district.name[locale]}`,
      });
    await heading(t('admin.routes.title', { city: nameOf(globals) }));
    await userEvent.click(await change(west));
    await userEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: t('admin.save'),
      }),
    );
    await waitFor(() => expect(message()).toBeVisible());
    await userEvent.click(await filter());
    await expect(await filter()).toBeChecked();
    await userEvent.click(await change(east));
    await screen.findByRole('dialog');

    const untouched = async (city: typeof cityA) => {
      await heading(t('admin.routes.title', { city: nameOf(globals, city) }));
      await expect(await filter()).not.toBeChecked();
      await expect(message()).toBeNull();
      await expect(screen.queryByRole('dialog')).toBeNull();
    };
    await router.navigate(`/cities/${cityB.id}/routes`);
    await untouched(cityB);
    await userEvent.click(await filter());
    await router.navigate(-1);
    await untouched(cityA);
  },
};
/** AC-01: another city does not say that its settings were saved. */
export const SettingsOfAnotherCity: Story = {
  args: { path: `${HOME}/settings` },
  beforeEach: () => {
    const restore = signedIn();
    const change = spyOn(api, 'changeSettings').mockResolvedValue(initialSettings);
    return () => {
      change.mockRestore();
      restore();
    };
  },
  play: async ({ globals }) => {
    const t = texts(globals);
    const saved = (city: typeof cityA) =>
      screen.queryByText(t('admin.settings.saved', { city: nameOf(globals, city) }));
    await screen.findByRole('textbox', { name: t('admin.settings.resolutionHours') });
    await userEvent.click(screen.getByRole('button', { name: t('admin.save') }));
    await waitFor(() => expect(saved(cityA)).toBeVisible());
    await router.navigate(`/cities/${cityB.id}/settings`);
    await heading(t('admin.settings.title', { city: nameOf(globals, cityB) }));
    await screen.findByRole('textbox', { name: t('admin.settings.resolutionHours') });
    await expect(saved(cityA)).toBeNull();
    await expect(saved(cityB)).toBeNull();
    await router.navigate(-1);
    await heading(t('admin.settings.title', { city: nameOf(globals) }));
    await screen.findByRole('textbox', { name: t('admin.settings.resolutionHours') });
    await expect(saved(cityA)).toBeNull();
  },
};

/** AC-NFR-02 */
export const LongNames: Story = {
  parameters: { windows: SIZES },
  beforeEach: () => {
    const restore = signedIn();
    spyOn(api, 'listCities').mockResolvedValue([{ ...cityA, name: longName }]);
    spyOn(api, 'listAdminCities').mockResolvedValue([{ ...adminCityA, name: longName }]);
    spyOn(api, 'listCategories').mockResolvedValue([{ ...roads, name: longName }]);
    return restore;
  },
  play: async ({ globals }) => {
    const city = globals.locale === 'en' ? longName.en : longName.uk;
    await heading(texts(globals)('admin.title', { city }));
  },
};
