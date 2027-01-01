import type { StaffMe } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import {
  follow,
  heading,
  hrefs,
  main,
  now,
  Portal,
  router,
  titleOf,
  visitedBy,
  type Globals,
} from './portal-story-kit.tsx';
import {
  executor,
  LONG_NAME,
  platformAdmin,
  portalAdmin,
  texts,
  withInactive,
  withLongNames,
} from './story-kit.tsx';

/** stage1-look-frame: the pages inside the frame of the portal. */
const meta: Meta<typeof Portal> = {
  title: 'Portal/Pages in the frame',
  component: Portal,
  args: { path: '/' },
  parameters: {
    header: true,
    forced: true,
    windows: [
      [768, 900],
      [1023, 768],
      [1024, 768],
      [640, 400],
    ],
  },
};
export default meta;
type Story = StoryObj<typeof Portal>;

const at = (width: number, height: number) => ({ windowSize: { width, height } });
const PHONE = at(360, 640);
const boxOf = (element: Element) => element.getBoundingClientRect();
const toggle = (globals: Globals) =>
  screen.getByRole('button', { name: texts(globals)('portal.menuButton') });
const link = (globals: Globals, name: string) =>
  within(screen.getByRole('navigation', { name: texts(globals)('portal.menu') })).getByRole(
    'link',
    { name },
  );
const open = async (globals: Globals) => {
  await userEvent.click(toggle(globals));
  await expect(toggle(globals)).toHaveAttribute('aria-expanded', 'true');
};
/** The nearest parent with an edge of its own. */
const blockOf = (element: Element): HTMLElement => {
  let block = element.parentElement;
  while (block && getComputedStyle(block).borderTopWidth === '0px') block = block.parentElement;
  if (!block?.closest('main')) throw new Error('no block with an edge');
  return block;
};

/** AC-06: every fact in one block, and the button under it. */
const THREE = [...withInactive, { ...withInactive[0]!, id: 'third' }];
const profile = (me: StaffMe, parameters: object): Story => ({
  parameters,
  beforeEach: visitedBy(me),
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(t('portal.home.title'));
    const block = blockOf(main().getByText(me.name));
    await expect(block).toContainElement(main().getByText(t(`portal.roles.${me.role}`)));
    await expect(within(block).queryByText(t('portal.field.city')) !== null).toBe(me.city !== null);
    await expect(within(block).queryAllByRole('listitem')).toHaveLength(me.units.length);
    if (me.units.length) await expect(block).toHaveTextContent(/неактивний|inactive/);
    const button = main().getByRole('button', { name: t('auth.signOut') });
    await expect(block).not.toContainElement(button);
    await expect(boxOf(button).top).toBeGreaterThanOrEqual(boxOf(block).bottom);
  },
});
const LONG_EXECUTOR = { ...withLongNames(executor), units: THREE };
export const Profile = profile(LONG_EXECUTOR, at(1280, 800));
export const ProfileOnPhone = profile(LONG_EXECUTOR, PHONE);
export const ProfileWithoutCity = profile(platformAdmin, at(1280, 800));

/** AC-07: one column, blocks with an edge, and the way to the other articles. */
const COLUMN = 672;
const helpList = (parameters: object): Story => ({
  args: { path: '/help' },
  parameters,
  beforeEach: visitedBy(platformAdmin),
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(t('help.title'));
    const list = main().getByRole('navigation', { name: t('help.list') });
    await expect(boxOf(blockOf(list)).width).toBeLessThanOrEqual(COLUMN);
    await expect(hrefs(list)).toHaveLength(13);
    for (const item of within(list).getAllByRole('link'))
      await expect(boxOf(item).height).toBeGreaterThanOrEqual(44);
    await userEvent.type(screen.getByLabelText(t('help.search')), 'zzz');
    await expect(main().getByRole('status')).toHaveTextContent(t('help.none'));
    await expect(main().queryByRole('navigation')).toBeNull();
    await expect(now()).toBe('/help');
    await userEvent.clear(screen.getByLabelText(t('help.search')));
    await expect(main().getByRole('navigation', { name: t('help.list') })).toBeVisible();
  },
});
export const HelpList = helpList(at(1280, 800));
export const HelpListOnPhone = helpList(PHONE);

const helpArticle = (slug: 'departments' | 'platform-admin-setup', parameters: object): Story => ({
  args: { path: `/help/${slug}` },
  parameters,
  beforeEach: visitedBy(platformAdmin),
  play: async ({ globals }) => {
    const t = texts(globals);
    const title = await heading(titleOf(globals, slug));
    const all = main().getByRole('link', { name: t('help.all') });
    const block = blockOf(main().getAllByRole('heading', { level: 2 })[0]!);
    await expect(boxOf(block).width).toBeLessThanOrEqual(COLUMN);
    await expect(boxOf(all).top).toBeGreaterThan(boxOf(title).top);
    await expect(boxOf(all).bottom).toBeLessThanOrEqual(boxOf(block).top);
    const related = main().queryByRole('navigation', { name: t('help.related') });
    if (slug === 'departments') {
      await expect(block).not.toContainElement(related);
      await expect(boxOf(related!).top).toBeGreaterThan(boxOf(block).bottom);
    }
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(innerWidth);
  },
});
export const ArticleWithRelated = helpArticle('departments', at(1280, 800));
export const ArticleWithCommands = helpArticle('platform-admin-setup', PHONE);

/** AC-04, AC-07: the pages without a section of their own. */
const plain = (path: string, title: 'portal.noAccess.title' | 'help.notFoundTitle'): Story => ({
  args: { path },
  parameters: PHONE,
  beforeEach: visitedBy(withLongNames(executor)),
  play: async ({ globals }) => {
    await heading(texts(globals)(title));
    await expect(document.querySelector('header')).toHaveTextContent(LONG_NAME);
  },
});
export const NotAvailable = plain('/staff', 'portal.noAccess.title');
export const ArticleNotFound = plain('/help/no-such-article', 'help.notFoundTitle');

/** AC-08: an open window covers the menu, and Back and Forward keep what is chosen in it. */
export const WindowOverTheMenu: Story = {
  args: { path: '/help' },
  parameters: { ...at(1280, 800), header: false, forced: false },
  beforeEach: visitedBy(platformAdmin),
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(t('help.title'));
    await userEvent.click(link(globals, t('portal.staff.title')));
    const change = { name: t('portal.staff.changeRole') };
    await userEvent.click((await screen.findAllByRole('button', change))[0]!);
    const dialog = () => screen.findByRole('dialog');
    const role = async () => within(await dialog()).getByLabelText(t('portal.field.role'));
    await userEvent.selectOptions(await role(), 'CONTROLLER');
    for (const item of document.querySelectorAll('header a')) {
      const { left, top, width, height } = boxOf(item);
      const hit = document.elementFromPoint(left + width / 2, top + height / 2);
      await expect(await dialog()).toContainElement(hit as HTMLElement);
    }
    await router.navigate(-1);
    await heading(t('help.title'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await router.navigate(1);
    await expect(await role()).toHaveValue('CONTROLLER');
  },
};

/** AC-08: what is typed stays while the menu opens, closes and leads to the help and back. */
export const TypedTextStays: Story = {
  args: { path: '/requests' },
  parameters: PHONE,
  beforeEach: visitedBy(portalAdmin),
  play: async ({ globals }) => {
    const t = texts(globals);
    await userEvent.click(await screen.findByRole('button', { name: t('portal.requests.review') }));
    const role = () => screen.findByLabelText(t('portal.field.role'));
    await userEvent.selectOptions(await role(), 'CONTROLLER');
    const field = await role();
    await open(globals);
    await userEvent.click(toggle(globals));
    await expect(await role()).toBe(field);
    await open(globals);
    await userEvent.click(link(globals, t('help.title')));
    await heading(t('help.title'));
    await open(globals);
    await userEvent.click(link(globals, t('portal.requests.title')));
    await expect(await role()).toHaveValue('CONTROLLER');
  },
};

/** AC-06, AC-07: the way of the pages of this part. */
export const FromHelpToProfile: Story = {
  args: { path: '/help' },
  parameters: { ...PHONE, forced: false },
  beforeEach: visitedBy(executor),
  play: async ({ globals }) => {
    const t = texts(globals);
    await heading(t('help.title'));
    await follow(
      await main()
        .findAllByRole('link')
        .then(([first]) => first!.textContent),
    );
    await open(globals);
    await userEvent.click(link(globals, t('portal.home.title')));
    await heading(t('portal.home.title'));
  },
};
