import type { StaffMe } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import {
  askedWho,
  becomes,
  heading,
  hrefs,
  main,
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
import {
  controller,
  executor,
  LONG_NAME,
  platformAdmin,
  portalAdmin,
  texts,
  withLongNames,
} from './story-kit.tsx';

/** stage1-look-frame: the menu of the portal beside the page, and above it in a narrow window. */
const meta: Meta<typeof Portal> = {
  title: 'Portal/Frame',
  component: Portal,
  args: { path: '/' },
  parameters: { header: true, forced: true },
};
export default meta;
type Story = StoryObj<typeof Portal>;

const at = (width: number, height: number) => ({ windowSize: { width, height } });
const PHONE = at(360, 640);
const LOW = [
  [1280, 400],
  [1280, 480],
  [360, 400],
  [320, 256],
] as const;
const WIDTHS = [
  [768, 900],
  [1023, 768],
  [1024, 768],
  [640, 400],
] as const;

const header = () => document.querySelector('header')!;
const boxOf = (element: Element) => element.getBoundingClientRect();
const toggle = (globals: Globals) =>
  screen.getByRole('button', { name: texts(globals)('portal.menuButton') });
const sections = (globals: Globals) =>
  screen.getByRole('navigation', { name: texts(globals)('portal.menu') });
const link = (globals: Globals, name: string) =>
  within(sections(globals)).getByRole('link', { name });
const open = async (globals: Globals) => {
  await userEvent.click(toggle(globals));
  await expect(toggle(globals)).toHaveAttribute('aria-expanded', 'true');
};
const expectClosed = async (globals: Globals) => {
  await expect(toggle(globals)).toHaveAttribute('aria-expanded', 'false');
  await expect(
    screen.queryByRole('navigation', { name: texts(globals)('portal.menu') }),
  ).toBeNull();
};

/** AC-01: name, language, links and person under each other, beside a page that scrolls. */
const column = (me: StaffMe, width: number, height: number): Story => ({
  args: { path: '/help' },
  parameters: at(width, height),
  beforeEach: visitedBy(me),
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(t('help.title'));
    const frame = boxOf(header());
    await expect([frame.left, frame.top, frame.width, frame.height]).toEqual([0, 0, 248, height]);
    await expect(getComputedStyle(header()).borderRightWidth).toBe('1px');
    await expect(boxOf(screen.getByRole('main')).left).toBe(276);
    await expect(screen.queryByRole('button', { name: t('portal.menuButton') })).toBeNull();
    const parts = [
      within(header()).getByRole('link', { name: t('portal.name') }),
      within(header()).getByRole('group', { name: t('app.language') }),
      ...within(sections(globals)).getAllByRole('link'),
      within(header()).getByText(me.name),
      within(header()).getByText(t(`portal.roles.${me.role}`)),
    ].map(boxOf);
    for (const [index, { top }] of parts.slice(1).entries())
      await expect(top).toBeGreaterThanOrEqual(parts[index]!.bottom - 1);
    const city = within(header()).queryByText(/^(Тестове місто|Test City)$/);
    await expect(city !== null).toBe(me.city !== null);
    await expect(boxOf(header().querySelector('p')!.parentElement!).bottom).toBeGreaterThan(
      height - 24,
    );
    await expect(within(header()).queryByRole('button', { name: t('auth.signOut') })).toBeNull();
    // A page longer than the window.
    const long = document.createElement('div');
    long.style.height = '3000px';
    screen.getByRole('main').append(long);
    scrollTo(0, 3000);
    await expect(scrollY).toBeGreaterThan(1000);
    await expect(boxOf(header()).top).toBe(0);
    long.remove();
    scrollTo(0, 0);
  },
});
export const ColumnOfExecutor = column(executor, 1280, 800);
export const ColumnOfController = column(controller, 1024, 768);
export const ColumnOfPortalAdmin = column(portalAdmin, 1024, 768);
export const ColumnOfPlatformAdmin = column(platformAdmin, 1280, 800);

/** AC-02: a short header without links and without the person. */
const short = (me: StaffMe, width: number, height: number, most: number): Story => ({
  parameters: at(width, height),
  beforeEach: visitedBy(me),
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(t('portal.home.title'));
    await expectClosed(globals);
    await expect(boxOf(header()).height).toBeLessThanOrEqual(most);
    await expect(getComputedStyle(header()).position).toBe('static');
    await expect(within(header()).getAllByRole('link')).toHaveLength(1);
    await expect(within(header()).getByText(me.name)).not.toBeVisible();
    for (const control of header().querySelectorAll('a, button'))
      if (control.checkVisibility()) await expect(boxOf(control).height).toBeGreaterThanOrEqual(44);
  },
});
export const ShortForExecutor = short(executor, 360, 640, 115);
export const ShortForPlatformAdmin = short(platformAdmin, 360, 640, 115);
export const ShortAtSmallest = short(platformAdmin, 320, 640, 170);
export const ShortBelowTheColumn = short(platformAdmin, 1023, 768, 115);

/** AC-03: the menu moves the page down, and every way out of it. */
export const MenuOnPhone: Story = {
  args: { path: '/complaints' },
  parameters: PHONE,
  beforeEach: withActivePerson(portalAdmin),
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(t('queue.title'));
    const before = boxOf(screen.getByRole('main')).top;
    await open(globals);
    await expect(toggle(globals)).toHaveFocus();
    await expect(hrefs(sections(globals))).toHaveLength(8);
    await expect(within(header()).getByText(portalAdmin.name)).toBeVisible();
    await expect(boxOf(screen.getByRole('main')).top).toBeGreaterThan(before + 7 * 44);
    await expect(boxOf(header()).bottom).toBeLessThanOrEqual(boxOf(screen.getByRole('main')).top);

    await userEvent.click(toggle(globals));
    await expectClosed(globals);
    await expect(toggle(globals)).toHaveFocus();

    // From a link of the menu too.
    await open(globals);
    link(globals, t('portal.staff.title')).focus();
    await userEvent.keyboard('{Escape}');
    await expectClosed(globals);
    await expect(toggle(globals)).toHaveFocus();

    // In the page, Escape and a press are not for the menu.
    await open(globals);
    main().getByRole('heading', { level: 1 }).focus();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(main().getByRole('heading', { level: 1 }));
    await expect(sections(globals)).toBeVisible();

    // The same address: the page stays.
    const asked = requested.length;
    await userEvent.click(link(globals, t('queue.title')));
    await expectClosed(globals);
    await expect(toggle(globals)).toHaveFocus();
    await expect(now()).toBe('/complaints');
    await expect(requested).toHaveLength(asked);

    await open(globals);
    await userEvent.click(link(globals, t('portal.staff.title')));
    await expect(await heading(t('portal.staff.title'))).toHaveFocus();
    await expectClosed(globals);
    await expect(scrollY).toBe(0);

    await open(globals);
    await router.navigate(-1);
    await waitFor(async () => expect(await heading(t('queue.title'))).toHaveFocus());
    await expectClosed(globals);
  },
};
/** AC-03, AC-NFR-02: the runner presses the menu with a real mouse, and Escape. */
export const MenuByMouse: Story = {
  parameters: { ...PHONE, mouse: true },
  beforeEach: visitedBy(portalAdmin),
  play: async ({ globals }) => {
    await heading(texts(globals)('portal.home.title'));
  },
};
/** AC-03 D-08: the link to the list drops the filters, and Back brings them with a closed menu. */
export const MenuOnFilteredList: Story = {
  args: { path: '/complaints?status=RESOLVED' },
  parameters: PHONE,
  beforeEach: withActivePerson(portalAdmin),
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(t('queue.title'));
    await open(globals);
    await userEvent.click(link(globals, t('queue.title')));
    await waitFor(() => expect(now()).toBe('/complaints'));
    await expectClosed(globals);
    await expect(toggle(globals)).toHaveFocus();
    await open(globals);
    await router.navigate(-1);
    await waitFor(() => expect(now()).toBe('/complaints?status=RESOLVED'));
    await expectClosed(globals);
  },
};
/** AC-03: a language change keeps the menu open. */
export const LanguageInOpenMenu: Story = {
  parameters: { ...PHONE, menu: 'open' },
  beforeEach: visitedBy(portalAdmin),
  play: async ({ globals }) => {
    await heading(texts(globals)('portal.home.title'));
    await open(globals);
    const other = globals.locale === 'en' ? 'uk' : 'en';
    const t = texts({ locale: other });
    const press = (language: string) => {
      const button = header().querySelector<HTMLElement>(`button[lang="${language}"]`)!;
      return userEvent.click(button);
    };
    await press(other);
    const links = await screen.findByRole('navigation', { name: t('portal.menu') });
    await expect(links).toHaveTextContent(t('portal.staff.title'));
    await expect(toggle({ locale: other })).toHaveAttribute('aria-expanded', 'true');
    await expect(header().querySelector(`button[lang="${other}"]`)).toHaveFocus();
    await press(String(globals.locale));
    await expect(await screen.findByRole('navigation')).toBeVisible();
  },
};

/** AC-04: exact links are in `header.stories.tsx`; here the marks, and the sections of others. */
const lacking = (me: StaffMe, paths: readonly string[], parameters: object): Story => ({
  parameters,
  beforeEach: visitedBy(me),
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(t('portal.home.title'));
    const isPhone = innerWidth < 1024;
    const marked = () => header().querySelectorAll('nav [aria-current]');
    await expect(marked()).toHaveLength(1);
    for (const path of paths) {
      const last = screen.getByRole('heading', { level: 1 });
      await router.navigate(path);
      // The next page may have the same heading, so the last one has to be gone first.
      await waitFor(() => expect(last).not.toBeInTheDocument());
      await heading(t('portal.noAccess.title'));
      if (isPhone) await open(globals);
      await expect(sections(globals)).toBeVisible();
      await expect(marked()).toHaveLength(0);
      if (isPhone) await userEvent.click(toggle(globals));
    }
    await expect(requested.filter((path) => /requests|accounts|complaints/.test(path))).toEqual([]);
    await router.navigate('/help/staff-access');
    await heading(titleOf(globals, 'staff-access'));
    await expect(marked()).toHaveLength(0);
  },
});
const CONTROLLER_LACKS = ['/moderation', '/requests', '/staff'];
const EXECUTOR_LACKS = ['/complaints/unrouted', ...CONTROLLER_LACKS, '/statistics'];
export const LackingExecutor = lacking(executor, EXECUTOR_LACKS, at(1280, 800));
export const LackingExecutorOnPhone = lacking(executor, EXECUTOR_LACKS, PHONE);
export const LackingController = lacking(controller, CONTROLLER_LACKS, at(1280, 800));
export const LackingPlatformAdmin = lacking(platformAdmin, ['/moderation'], PHONE);

/** AC-05: no menu, no button and no name while nobody is known. */
const withoutMenu = (path: string, who: Visitor, parameters: object, asks: boolean): Story => ({
  args: { path },
  parameters,
  beforeEach: visitedBy(who),
  play: async ({ globals }) => {
    const t = texts(globals);
    await screen.findByRole('main');
    if (asks) await waitFor(() => expect(askedWho()).toBeGreaterThan(0));
    if (who === 'failure')
      // After the repeated questions.
      await screen.findByRole('button', { name: t('state.retry') }, { timeout: 8000 });
    await expect(screen.queryByRole('navigation')).toBeNull();
    await expect(screen.queryByRole('button', { name: t('portal.menuButton') })).toBeNull();
    await expect(document.body).not.toHaveTextContent(portalAdmin.name);
    await expect(askedWho() > 0).toBe(asks);
  },
});
export const Checking = withoutMenu('/', 'never', PHONE, true);
export const CheckFailed = withoutMenu('/complaints', 'failure', at(1280, 800), true);
export const UnknownAddress = withoutMenu('/no-such-page', portalAdmin, at(1280, 800), false);
export const UnknownAddressOnPhone = withoutMenu('/no-such-page', portalAdmin, PHONE, false);

/** AC-05: another tab. Nothing of the person before stays. */
export const OtherPersonInOtherTab: Story = {
  parameters: PHONE,
  beforeEach: visitedBy(portalAdmin),
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(t('portal.home.title'));
    await open(globals);
    becomes({ ...executor, name: 'Олена Шевчук' });
    window.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() => expect(document.body).toHaveTextContent('Олена Шевчук'));
    await expectClosed(globals);
    await open(globals);
    await expect(hrefs(sections(globals))).toEqual(['/', '/complaints', '/help']);
    await expect(document.body).not.toHaveTextContent(portalAdmin.name);
    becomes('nobody');
    window.dispatchEvent(new Event('visibilitychange'));
    await heading(t('auth.signInTitle'));
    await expect(screen.queryByRole('navigation')).toBeNull();
    await expect(document.body).not.toHaveTextContent('Олена Шевчук');
  },
};

/** AC-NFR-02, AC-NFR-04: long names, low windows, every width and the way over 1024 px. */
const LONG = withLongNames(portalAdmin);
const shapes = (parameters: object, me: StaffMe = LONG): Story => ({
  parameters: { windows: [...WIDTHS, ...LOW], ...parameters },
  beforeEach: visitedBy(me),
  play: async ({ globals }) => {
    await heading(texts(globals)('portal.home.title'));
    await expect(within(header()).getByText(me.name)).toBeInTheDocument();
  },
});
export const LongNames = shapes({ focusAt: LOW });
export const LongNamesInOpenMenu = shapes({ ...PHONE, menu: 'open', focusAt: LOW });
export const LongNamesWithSpaces = shapes(
  { ...PHONE, menu: 'open' },
  { ...LONG, name: 'Олександра-Вікторія '.repeat(5).trim() },
);
export const PersonInLowColumn: Story = {
  parameters: at(1280, 400),
  beforeEach: visitedBy(LONG),
  play: async ({ globals }) => {
    await heading(texts(globals)('portal.home.title'));
    const role = within(header()).getByText(texts(globals)('portal.roles.PORTAL_ADMIN'));
    await expect(boxOf(role).bottom).toBeGreaterThan(400);
    header().scrollTo(0, header().scrollHeight);
    await expect(boxOf(role).bottom).toBeLessThanOrEqual(400);
    await expect(scrollY).toBe(0);
    await expect(header()).toHaveTextContent(LONG_NAME);
    header().scrollTo(0, 0);
  },
};
const MENU = 'header button[aria-expanded]';
export const OverTheWidth: Story = {
  args: { path: '/help' },
  parameters: {
    ...at(1280, 800),
    turns: [
      [1023, 768],
      [1024, 768],
      [360, 640],
      [1280, 800],
    ],
    across: [
      { focus: MENU, from: [1023, 768], to: [1024, 768], then: 'header nav a' },
      { focus: 'header nav a[href="/staff"]', from: [1024, 768], to: [1023, 768], then: MENU },
      { focus: 'main input', from: [1280, 800], to: [360, 640], then: 'main input' },
      { focus: 'main input', from: [360, 640], to: [1280, 800], then: 'main input' },
    ],
  },
  beforeEach: visitedBy(portalAdmin),
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(t('help.title'));
    await userEvent.type(screen.getByLabelText(t('help.search')), 'a');
  },
};
/** The menu was open before the window became wide, and is closed after it is narrow again. */
export const OpenOverTheWidth: Story = {
  parameters: {
    ...PHONE,
    menu: 'open',
    across: [
      { focus: MENU, from: [360, 640], to: [1280, 800], then: 'header nav a' },
      { focus: 'header nav a[href="/help"]', from: [1280, 800], to: [360, 640], then: MENU },
    ],
  },
  beforeEach: visitedBy(portalAdmin),
  play: async ({ globals }) => {
    await heading(texts(globals)('portal.home.title'));
    await open(globals);
  },
};

/** AC-NFR-01: the warning lies over the open menu, and the menu is there after it. */
const warned = (more: object, answer?: 'stay'): Story => ({
  parameters: { ...PHONE, header: false, forced: false, ...more },
  beforeEach: visitedBy({
    ...portalAdmin,
    session: { idleSeconds: 303, endsInSeconds: 43_200, warningSeconds: 300 },
  }),
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(t('portal.home.title'));
    await open(globals);
    link(globals, t('portal.staff.title')).focus();
    const dialog = await screen.findByRole('alertdialog', {}, { timeout: 8000 });
    await expect(dialog).toContainElement(document.activeElement as HTMLElement);
    // The extended session is long, so the warning does not come back during the checks.
    becomes(portalAdmin);
    if (answer !== 'stay') return;
    await userEvent.click(within(dialog).getByRole('button', { name: t('portal.session.stay') }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await expect(toggle(globals)).toHaveAttribute('aria-expanded', 'true');
    await expect(link(globals, t('portal.staff.title'))).toHaveFocus();
  },
});
export const WarningOverMenu = warned({ escape: true });
export const WarningAnswered = warned({}, 'stay');
