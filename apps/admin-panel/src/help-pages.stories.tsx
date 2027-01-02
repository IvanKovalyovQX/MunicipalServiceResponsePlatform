import { toLocale } from '@msrp/i18n';
import { helpArticle, type HelpSlug } from '@msrp/ui/help';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { expect, screen, spyOn, userEvent, waitFor, within } from 'storybook/test';
import { panelRoutes } from './routes.tsx';
import { api, queryClient } from './session.ts';
import { admin, answerAs, cityA, expectBlock, never, SIZES, texts, WIDE } from './story-kit.tsx';

type Router = ReturnType<typeof createMemoryRouter>;
let router: Router;

/** The whole panel as it is started, at one address. */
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
/** The browser counts only real clicks, and the focus follows a person, not a redirect. */
const asPerson = () => {
  const restore = answerAs(admin);
  Object.defineProperty(navigator, 'userActivation', {
    configurable: true,
    value: { hasBeenActive: true, isActive: true },
  });
  return () => {
    Reflect.deleteProperty(navigator, 'userActivation');
    restore();
  };
};
const meta: Meta<typeof Panel> = {
  title: 'Admin/Help',
  component: Panel,
  args: { path: '/help' },
  parameters: { header: true, forced: true },
  beforeEach: asPerson,
};
export default meta;
type Story = StoryObj<typeof Panel>;
type Globals = Record<string, unknown>;

const ARTICLES = [
  ...['complaints-view', 'statistics', 'staff-management', 'panel-first-steps'],
  ...['new-city', 'map-update', 'district-boundaries', 'categories', 'departments'],
  ...['routes', 'settings', 'rejection-reasons', 'overdue-thresholds', 'staff-access'],
  'platform-admin-setup',
].map((slug) => `/help/${slug}`);

const titleOf = (globals: Globals, slug: HelpSlug) =>
  helpArticle(toLocale(String(globals.locale)), slug).title;
const heading = (name: string) => screen.findByRole('heading', { level: 1, name });
const main = () => within(screen.getByRole('main'));
const hrefs = (element: HTMLElement) =>
  within(element)
    .getAllByRole('link')
    .map((link) => link.getAttribute('href'));
const now = () => router.state.location.pathname + router.state.location.search;
const follow = async (name: string) => userEvent.click(await main().findByRole('link', { name }));
const headerLink = (globals: Globals) =>
  within(screen.getByRole('banner')).queryByRole('link', { name: texts(globals)('help.title') });
/** Nothing of an article is on the page. */
const noArticle = async (globals: Globals) => {
  for (const slug of ['categories', 'settings', 'staff-access'] as const) {
    await expect(document.body).not.toHaveTextContent(titleOf(globals, slug));
  }
  await expect(document.querySelector('a[href^="/help"]')).toBeNull();
};

/** stage1-look-admin AC-06: one column for reading, and blocks with an edge. */
const expectReading = () =>
  expect(screen.getByRole('main').getBoundingClientRect().width).toBeLessThanOrEqual(672);
const listLook = (parameters: object): Story => ({
  parameters,
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(t('help.title'));
    await expectReading();
    const list = screen.getByRole('navigation', { name: t('help.list') });
    await expect(hrefs(list)).toEqual(ARTICLES);
    await expectBlock(list.parentElement!);
  },
});
export const HelpList = listLook({ windows: SIZES });
export const HelpListOnWideScreen = listLook(WIDE);
const articleLook = (parameters: object): Story => ({
  args: { path: '/help/settings' },
  parameters,
  play: async ({ globals }) => {
    await heading(titleOf(globals, 'settings'));
    await expectReading();
    const [table] = main().getAllByRole('table');
    const frame = table!.closest('[role="group"]')!;
    await expect(getComputedStyle(frame).overflowX).toBe('auto');
    let block: Element = frame;
    while (
      block.parentElement!.tagName !== 'MAIN' &&
      getComputedStyle(block).borderTopLeftRadius !== '14px'
    )
      block = block.parentElement!;
    await expectBlock(block);
  },
});
export const HelpArticle = articleLook({ windows: SIZES });
export const HelpArticleOnWideScreen = articleLook(WIDE);
export const HelpMissing: Story = {
  args: { path: '/help/no-such-article' },
  parameters: WIDE,
  play: async ({ globals }) => {
    await heading(texts(globals)('help.notFoundTitle'));
    await expectReading();
  },
};

/** stage1-help-admin AC-01 AC-NFR-01 DOC-01 P-1: from the first page by keyboard to a result. */
export const ListInPanel: Story = {
  args: { path: '/' },
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(t('cities'));
    const link = headerLink(globals);
    if (!link) throw new Error('No link to the help');
    await expect(link).not.toHaveAttribute('aria-current');
    link.focus();
    await userEvent.keyboard('{Enter}');
    await expect(await heading(t('help.title'))).toHaveFocus();
    await expect(now()).toBe('/help');
    await expect(headerLink(globals)).toHaveAttribute('aria-current', 'page');
    const list = screen.getByRole('navigation', { name: t('help.list') });
    await expect(hrefs(list)).toEqual(ARTICLES);
    await expect(document.querySelector('a[target]')).toBeNull();
    const search = screen.getByLabelText(t('help.search'));
    await expect(search).toHaveAccessibleDescription(t('help.searchHint'));
    await userEvent.tab();
    await expect(search).toHaveFocus();
    await userEvent.keyboard(globals.locale === 'en' ? 'typing in a form' : 'набір тексту');
    await expect(main().getByRole('status')).toHaveTextContent(t('help.found', { number: 1 }));
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    await expect(await heading(titleOf(globals, 'panel-first-steps'))).toHaveFocus();
    await expect(now()).toBe('/help/panel-first-steps');
  },
};

/** stage1-help-admin AC-02 D-12 D-15: the router moves between the articles, and the focus with it. */
export const RelatedAndBack: Story = {
  args: { path: '/help/settings' },
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(titleOf(globals, 'settings'));
    await expect(document.title).toBe(`${titleOf(globals, 'settings')} – ${t('admin.name')}`);
    await expect(main().getAllByRole('table')[0]).toBeVisible();
    await expect(headerLink(globals)).not.toHaveAttribute('aria-current');
    await follow(t('help.all'));
    await expect(await heading(t('help.title'))).toHaveFocus();
    await follow(titleOf(globals, 'categories'));
    await expect(await heading(titleOf(globals, 'categories'))).toHaveFocus();
    const related = main().getByRole('navigation', { name: t('help.related') });
    await expect(hrefs(related)).toEqual(['/help/routes', '/help/staff-access']);
    await follow(titleOf(globals, 'routes'));
    await expect(await heading(titleOf(globals, 'routes'))).toHaveFocus();
    await expect(now()).toBe('/help/routes');
  },
};

/** stage1-help-admin AC-02: the same page for another role's article and for one that is not there. */
const notFound = (path: string): Story => ({
  args: { path },
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(t('help.notFoundTitle'));
    await expect(main().getByText(t('help.notFound'))).toBeVisible();
    await expect(hrefs(screen.getByRole('main'))).toEqual(['/help']);
    await expect(document.body).not.toHaveTextContent(titleOf(globals, 'complaints-executor'));
    await follow(t('help.all'));
    await heading(t('help.title'));
  },
});
export const OtherRoleArticle = notFound('/help/complaints-executor');
export const UnknownSlug = notFound('/help/no-such-article');

/** stage1-help-admin AC-03 P-3: also the article that the portal shows to everybody. */
const sentToSignIn = (path: string, returnTo: string): Story => ({
  args: { path },
  beforeEach: () => answerAs(null),
  play: async ({ globals }) => {
    await heading(texts(globals)('auth.signInTitle'));
    await expect(now()).toBe(`/sign-in?${new URLSearchParams({ returnTo })}`);
    await noArticle(globals);
  },
});
export const GuestSentToSignIn = sentToSignIn('/help?x=1', '/help');
export const GuestSentFromStaffAccess = sentToSignIn('/help/staff-access', '/help/staff-access');

/** stage1-help-admin AC-03 D-12: through both steps to the article that was asked for. */
export const ReturnAfterSignIn: Story = {
  args: { path: '/help/settings' },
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
    await heading(titleOf(globals, 'settings'));
    await expect(now()).toBe('/help/settings');
  },
};
/** stage1-help-admin AC-03: nothing of the article stays after the end. */
export const ArticleSessionEnds: Story = {
  args: { path: '/help/settings' },
  play: async ({ globals }) => {
    await heading(titleOf(globals, 'settings'));
    queryClient.setQueryData(['staff', 'me'], null);
    await heading(texts(globals)('auth.signInTitle'));
    await expect(now()).toContain('returnTo=%2Fhelp%2Fsettings');
    await expect(now()).toContain('notice=expired');
    await noArticle(globals);
  },
};
let asked = 0;
/** stage1-help-admin AC-03 */
export const WhileChecking: Story = {
  parameters: { card: false },
  args: { path: '/help/staff-access' },
  beforeEach: () => {
    const restore = answerAs(admin);
    asked = 0;
    spyOn(api, 'getMe').mockImplementation(() => {
      asked += 1;
      return never();
    });
    return restore;
  },
  play: async ({ globals }) => {
    await waitFor(() => expect(asked).toBeGreaterThan(0));
    await heading(texts(globals)('admin.name'));
    await noArticle(globals);
  },
};
/** stage1-help-admin AC-03 ROLE-02 P-1: the panel has no articles for anybody else. */
export const NoAccessOnHelp: Story = {
  args: { path: '/help/staff-access' },
  beforeEach: () => answerAs({ ...admin, role: 'PORTAL_ADMIN' }),
  play: async ({ globals }) => {
    await heading(texts(globals)('admin.noAccessTitle'));
    await noArticle(globals);
  },
};
/** stage1-help-admin AC-03 P-7 */
export const PageNotFound: Story = {
  parameters: { card: false },
  args: { path: '/no-such-page' },
  play: async ({ globals }) => {
    await heading(texts(globals)('portal.notFound'));
    await noArticle(globals);
  },
};

/** stage1-help-admin AC-04 P-2: leaving the page by the header gives up what was not saved. */
export const TypedValueAfterHelp: Story = {
  args: { path: `/cities/${cityA.id}/settings` },
  play: async ({ globals }) => {
    const t = texts(globals);
    const field = () => screen.findByRole('textbox', { name: t('admin.settings.resolutionHours') });
    await expect(await field()).toHaveValue('14');
    await userEvent.clear(await field());
    await userEvent.type(await field(), '15');
    await expect(await field()).toHaveValue('15');
    const link = headerLink(globals);
    if (!link) throw new Error('No link to the help');
    await userEvent.click(link);
    await heading(t('help.title'));
    await router.navigate(-1);
    await expect(await field()).toHaveValue('14');
  },
};
