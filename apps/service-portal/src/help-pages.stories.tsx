import type { StaffMe } from '@msrp/contracts';
import { toLocale } from '@msrp/i18n';
import { helpArticle, type HelpSlug } from '@msrp/ui/help';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import {
  askedWho,
  becomes,
  follow,
  heading,
  hrefs,
  main,
  menu,
  now,
  Portal,
  requested,
  router,
  titleOf,
  visitedBy,
  withActivePerson,
  type Globals,
  type Visitor,
} from './portal-story-kit.tsx';
import { controller, executor, platformAdmin, portalAdmin, texts } from './story-kit.tsx';

const meta: Meta<typeof Portal> = {
  title: 'Portal/Help',
  component: Portal,
  parameters: {
    header: true,
    windows: [
      [1024, 768],
      [768, 900],
      [640, 400],
    ],
  },
  args: { path: '/help' },
};
export default meta;
type Story = StoryObj<typeof Portal>;

const menuOf = (me: StaffMe, sections: string[], articles: HelpSlug[]): Story => ({
  beforeEach: visitedBy(me),
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(t('help.title'));
    const header = screen.getByRole('navigation', { name: t('portal.menu') });
    await expect(hrefs(header)).toEqual(['/', ...sections, '/help']);
    const last = within(header).getByRole('link', { name: t('help.title') });
    await expect(last).toHaveAttribute('aria-current', 'page');
    const list = screen.getByRole('navigation', { name: t('help.list') });
    await expect(hrefs(list)).toEqual(articles.map((slug) => `/help/${slug}`));
    await expect(document.querySelector('main a[target]')).toBeNull();
  },
});
const LISTS = ['/complaints', '/complaints/unrouted'];
/** stage1-help-portal AC-01 DOC-01 DOC-02 ROLE-01 */
export const MenuExecutor = menuOf(
  executor,
  ['/complaints'],
  ['complaints-executor', 'staff-access'],
);
export const MenuController = menuOf(
  controller,
  [...LISTS, '/statistics'],
  ['complaints-view', 'statistics', 'staff-access'],
);
export const MenuPortalAdmin = menuOf(
  portalAdmin,
  [...LISTS, '/moderation', '/requests', '/staff', '/statistics'],
  ['complaints-portal-admin', 'statistics', 'staff-management', 'staff-access'],
);
export const MenuPlatformAdmin = menuOf(
  platformAdmin,
  [...LISTS, '/requests', '/staff', '/statistics'],
  [
    ...(['complaints-view', 'statistics', 'staff-management'] as const),
    ...(['panel-first-steps', 'new-city', 'map-update', 'district-boundaries'] as const),
    ...(['categories', 'departments', 'routes'] as const),
    ...(['settings', 'rejection-reasons', 'overdue-thresholds'] as const),
    ...(['staff-access', 'platform-admin-setup'] as const),
  ],
);

/** stage1-help-portal AC-03: the same page for another role's article and for one that is not there. */
const notFound = (path: string, me: StaffMe = executor): Story => ({
  args: { path },
  beforeEach: visitedBy(me),
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(t('help.notFoundTitle'));
    await expect(main().getByText(t('help.notFound'))).toBeVisible();
    await expect(hrefs(screen.getByRole('main'))).toEqual(['/help']);
    await expect(document.body).not.toHaveTextContent(titleOf(globals, 'settings'));
    await follow(t('help.all'));
    await heading(t('help.title'));
  },
});
export const OtherRoleArticle = notFound('/help/settings');
/** stage2-help-statistics AC-01: executors have no statistics. */
export const StatisticsForExecutor = notFound('/help/statistics');
export const UnknownSlug = notFound('/help/no-such-article');
export const SlugConstructor = notFound('/help/constructor', platformAdmin);
/** The proof that the address above is a real article. */
export const OwnRoleArticle: Story = {
  args: { path: '/help/settings' },
  beforeEach: visitedBy(platformAdmin),
  play: async ({ globals }) => {
    await heading(titleOf(globals, 'settings'));
    await expect(document.title).toContain(titleOf(globals, 'settings'));
    await expect(main().getAllByRole('table')[0]).toBeVisible();
  },
};

/** stage1-help-portal AC-03 */
const sentToSignIn = (path: string, returnTo: string): Story => ({
  args: { path },
  beforeEach: visitedBy('nobody'),
  play: async ({ globals }) => {
    await heading(texts(globals)('auth.signInTitle'));
    await expect(now()).toBe(`/sign-in?${new URLSearchParams({ returnTo })}`);
  },
});
export const GuestSentToSignIn = sentToSignIn('/help', '/help');
export const GuestSentFromArticle = sentToSignIn(
  '/help/complaints-executor?x=1',
  '/help/complaints-executor',
);

/** stage1-help-portal AC-04 DOC-04: the whole article, no menu and a way to sign in. */
const readByGuest = async (globals: Globals) => {
  const t = texts(globals);
  await heading(titleOf(globals, 'staff-access'));
  const { blocks, text } = helpArticle(toLocale(String(globals.locale)), 'staff-access');
  for (const line of text.split('\n')) {
    await expect(screen.getByRole('main').textContent).toContain(line);
  }
  const sections = blocks.flatMap((block) => (block.kind === 'heading' ? [block.text] : []));
  await expect(
    main()
      .getAllByRole('heading', { level: 2 })
      .map(({ textContent }) => textContent),
  ).toEqual(sections);
  await expect(menu()).toBeNull();
  await expect(hrefs(screen.getByRole('main'))).toEqual(['/sign-in']);
  await expect(main().getByRole('link')).toHaveTextContent(t('auth.signIn'));
};
const publicFor = (who: Visitor): Story => ({
  args: { path: '/help/staff-access' },
  beforeEach: visitedBy(who),
  play: async ({ globals }) => {
    await waitFor(() => expect(askedWho()).toBeGreaterThan(0));
    await readByGuest(globals);
    await expect(now()).toBe('/help/staff-access');
  },
});
export const PublicForGuest = publicFor('nobody');
export const PublicWhileChecking = publicFor('never');
export const PublicCheckFailed = publicFor('failure');
export const PublicSignedIn: Story = {
  args: { path: '/help/staff-access' },
  beforeEach: visitedBy(executor),
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(titleOf(globals, 'staff-access'));
    const header = await screen.findByRole('navigation', { name: t('portal.menu') });
    await expect(hrefs(header)).toEqual(['/', '/complaints', '/help']);
    await expect(screen.queryByRole('link', { name: t('auth.signIn') })).toBeNull();
    await expect(hrefs(screen.getByRole('main'))).toEqual(['/help']);
  },
};

/** The person comes back to the tab, and the server no longer knows them. */
const endSession = () => {
  becomes('nobody');
  window.dispatchEvent(new Event('visibilitychange'));
};
/** stage1-help-portal AC-04 */
export const PublicSessionEnds: Story = {
  args: { path: '/help/staff-access' },
  beforeEach: visitedBy(executor),
  play: async ({ globals }) => {
    await screen.findByRole('navigation', { name: texts(globals)('portal.menu') });
    endSession();
    await waitFor(() =>
      expect(screen.queryByRole('navigation', { name: texts(globals)('portal.menu') })).toBeNull(),
    );
    await readByGuest(globals);
  },
};
/** stage1-help-portal AC-03: on any other article the person signs in and comes back. */
export const ArticleSessionEnds: Story = {
  args: { path: '/help/complaints-executor' },
  beforeEach: visitedBy(executor),
  play: async ({ globals }) => {
    await heading(titleOf(globals, 'complaints-executor'));
    endSession();
    await heading(texts(globals)('auth.signInTitle'));
    await expect(now()).toContain('returnTo=%2Fhelp%2Fcomplaints-executor');
    await expect(now()).toContain('notice=expired');
  },
};

/** stage1-help-portal AC-02 AC-NFR-01 D-15: related articles, the list, and the focus on the new page. */
export const RelatedAndBack: Story = {
  args: { path: '/help/departments' },
  beforeEach: withActivePerson(platformAdmin),
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(titleOf(globals, 'departments'));
    const related = main().getByRole('navigation', { name: t('help.related') });
    await expect(hrefs(related)).toEqual(['/help/categories', '/help/routes']);
    await follow(titleOf(globals, 'routes'));
    await expect(await heading(titleOf(globals, 'routes'))).toHaveFocus();
    await expect(now()).toBe('/help/routes');
    await expect(main().queryByText(t('help.related'))).toBeNull();
    await follow(t('help.all'));
    await expect(await heading(t('help.title'))).toHaveFocus();
    await follow(titleOf(globals, 'staff-access'));
    await expect(await heading(titleOf(globals, 'staff-access'))).toHaveFocus();
  },
};

/** stage1-help-portal AC-07 D-08: an open review stays while its owner reads the help. */
export const UnsentWorkSurvivesHelp: Story = {
  args: { path: '/requests' },
  beforeEach: visitedBy(portalAdmin),
  play: async ({ globals }) => {
    const t = texts(globals);
    await userEvent.click(await screen.findByRole('button', { name: t('portal.requests.review') }));
    const role = () => screen.findByLabelText(t('portal.field.role'));
    await userEvent.selectOptions(await role(), 'CONTROLLER');
    const header = () => within(screen.getByRole('navigation', { name: t('portal.menu') }));
    await userEvent.click(header().getByRole('link', { name: t('help.title') }));
    await follow(titleOf(globals, 'staff-management'));
    await heading(titleOf(globals, 'staff-management'));
    await follow(t('help.all'));
    await follow(titleOf(globals, 'complaints-portal-admin'));
    await heading(titleOf(globals, 'complaints-portal-admin'));
    await expect(screen.queryByLabelText(t('portal.field.role'))).toBeNull();
    await userEvent.click(header().getByRole('link', { name: t('portal.requests.title') }));
    await expect(await role()).toHaveValue('CONTROLLER');
  },
};
/** stage1-help-portal AC-07: a dialog covers the menu, so its owner leaves with "Back". */
export const DialogSurvivesHelp: Story = {
  args: { path: '/help' },
  beforeEach: visitedBy(platformAdmin),
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(t('help.title'));
    const header = within(screen.getByRole('navigation', { name: t('portal.menu') }));
    await userEvent.click(header.getByRole('link', { name: t('portal.staff.title') }));
    const change = { name: t('portal.staff.changeRole') };
    await userEvent.click((await screen.findAllByRole('button', change))[0]!);
    const dialog = async () => within(await screen.findByRole('dialog'));
    await userEvent.selectOptions(
      (await dialog()).getByLabelText(t('portal.field.role')),
      'CONTROLLER',
    );
    await router.navigate(-1);
    await heading(t('help.title'));
    await follow(titleOf(globals, 'staff-management'));
    await heading(titleOf(globals, 'staff-management'));
    await expect(screen.queryByRole('dialog')).toBeNull();
    await router.navigate(-1);
    await heading(t('help.title'));
    await userEvent.click(
      within(screen.getByRole('navigation', { name: t('portal.menu') })).getByRole('link', {
        name: t('portal.staff.title'),
      }),
    );
    await expect((await dialog()).getByLabelText(t('portal.field.role'))).toHaveValue('CONTROLLER');
  },
};

/** stage1-help-portal AC-06 D-05 */
export const TypingSendsNothing: Story = {
  beforeEach: visitedBy(executor),
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(t('help.title'));
    await waitFor(() => expect(askedWho()).toBeGreaterThan(0));
    const before = requested.length;
    await userEvent.type(screen.getByLabelText(t('help.search')), 'zzz');
    await expect(main().getByRole('status')).toHaveTextContent(t('help.none'));
    await expect(requested).toHaveLength(before);
    await expect(now()).toBe('/help');
  },
};
/** stage1-help-portal AC-06 */
export const QueryGoneAfterLeaving: Story = {
  beforeEach: visitedBy(executor),
  play: async ({ globals }) => {
    const t = texts(globals);
    const field = () => screen.findByLabelText(t('help.search'));
    await userEvent.type(await field(), 'a');
    await expect(await field()).toHaveValue('a');
    const header = () => within(screen.getByRole('navigation', { name: t('portal.menu') }));
    await userEvent.click(header().getByRole('link', { name: t('queue.title') }));
    await heading(t('queue.title'));
    await userEvent.click(header().getByRole('link', { name: t('help.title') }));
    await expect(await field()).toHaveValue('');
  },
};
