import type { StaffMe } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { PortalPage } from './portal-page.tsx';
import { controller, executor, inRouter, platformAdmin, portalAdmin, texts } from './story-kit.tsx';

/** stage1-look-base AC-04: what every person has in the header. */
const meta: Meta = {
  title: 'Portal/Header',
  decorators: [inRouter],
  parameters: { header: true, forced: true, path: '/' },
};
export default meta;
type Story = StoryObj;

const LABELS = {
  '/': 'portal.home.title',
  '/complaints': 'queue.title',
  '/complaints/unrouted': 'queue.unrouted',
  '/moderation': 'queue.label.moderation',
  '/requests': 'portal.requests.title',
  '/staff': 'portal.staff.title',
  '/statistics': 'statistics.title',
  '/help': 'help.title',
} as const;

function headerOf(me: StaffMe | undefined, paths: readonly (keyof typeof LABELS)[]): Story {
  return {
    render: (_args, { globals }) => (
      <PortalPage me={me} title={texts(globals)('portal.home.title')}>
        {null}
      </PortalPage>
    ),
    play: async ({ canvasElement, globals }) => {
      const t = texts(globals);
      const header = within(canvasElement.querySelector('header')!);
      const [name, ...links] = header.getAllByRole('link');
      await expect(name).toHaveAccessibleName(t('portal.name'));
      const mark = name!.querySelector('svg');
      await expect(mark).toBeVisible();
      await expect(mark).toHaveAttribute('aria-hidden', 'true');
      await expect(links.map((link) => [link.getAttribute('href'), link.textContent])).toEqual(
        paths.map((path) => [path, t(LABELS[path])]),
      );
      for (const link of links) {
        await expect(link).toBeVisible();
        // stage1-look-frame AC-01: decoration, and the name is the text alone.
        await expect(link.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(1);
      }
      if (me) {
        await expect(links[0]).toHaveAttribute('aria-current', 'page');
        await expect(getComputedStyle(links[0]!)).toMatchObject({
          fontWeight: '700',
          color: 'rgb(8, 68, 76)',
          backgroundColor: 'rgb(227, 240, 239)',
        });
      }
      await expect(header.getByRole('group', { name: t('app.language') })).toBeVisible();
      await expect(header.queryByRole('button', { name: t('auth.signOut') })).toBeNull();
    },
  };
}

export const BeforeSignIn = headerOf(undefined, []);
export const Executor = headerOf(executor, ['/', '/complaints', '/help']);
export const Controller = headerOf(controller, [
  '/',
  '/complaints',
  '/complaints/unrouted',
  '/statistics',
  '/help',
]);
export const PortalAdmin = headerOf(portalAdmin, [
  '/',
  '/complaints',
  '/complaints/unrouted',
  '/moderation',
  '/requests',
  '/staff',
  '/statistics',
  '/help',
]);
export const PlatformAdmin = headerOf(platformAdmin, [
  '/',
  '/complaints',
  '/complaints/unrouted',
  '/requests',
  '/staff',
  '/statistics',
  '/help',
]);

/** stage3-city-language AC-02 NFR-01: the switch of this application still saves each choice. */
export const SwitchSavesTheChoice: Story = {
  ...PlatformAdmin,
  beforeEach: () => {
    localStorage.removeItem('msrp.locale');
    return () => localStorage.removeItem('msrp.locale');
  },
  play: async ({ canvasElement, globals }) => {
    const button = (locale: string) =>
      within(canvasElement).getByRole('button', { name: locale === 'en' ? /^EN – / : /^УК – / });
    const shown = String(globals.locale);
    for (const locale of [shown === 'en' ? 'uk' : 'en', shown]) {
      await userEvent.click(button(locale));
      await expect(localStorage.getItem('msrp.locale')).toBe(locale);
      await expect(button(locale)).toHaveAttribute('aria-pressed', 'true');
    }
  },
};
