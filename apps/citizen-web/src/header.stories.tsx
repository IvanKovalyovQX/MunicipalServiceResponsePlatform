import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { expect, within } from 'storybook/test';
import { SitePage } from './site-header.tsx';
import { resident, texts, withSession } from './story-kit.tsx';

/** stage1-look-base AC-04: what every person has in the header. */
const meta: Meta = { title: 'Citizen/Header', parameters: { header: true, forced: true } };
export default meta;
type Story = StoryObj;

const LINKS = {
  'auth.signIn': 'person',
  'complaint.mine': 'list',
  'auth.account': 'person',
} as const;

function headerOf(at: string, names: readonly (keyof typeof LINKS)[]): Story {
  return {
    render: (_args, { globals }) => (
      <MemoryRouter initialEntries={[at]}>
        <SitePage title={texts(globals)('auth.account')}>{null}</SitePage>
      </MemoryRouter>
    ),
    play: async ({ canvasElement, globals }) => {
      const t = texts(globals);
      const header = within(canvasElement.querySelector('header')!);
      const [name, ...links] = header.getAllByRole('link');
      await expect(name).toHaveAccessibleName(t('app.name'));
      await expect(name).toHaveAttribute('href', '/');
      await expect(name!.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
      await expect(links.map(({ textContent }) => textContent)).toEqual(names.map((it) => t(it)));
      for (const [index, link] of links.entries()) {
        await expect(link).toBeVisible();
        const icon = link.querySelector('svg');
        await expect(icon).toHaveAttribute('data-icon', LINKS[names[index]!]);
        await expect(icon).toHaveAttribute('aria-hidden', 'true');
      }
      const current = links.filter((link) => link.ariaCurrent === 'page');
      await expect(current.map((link) => link.getAttribute('href'))).toEqual([at]);
      await expect(getComputedStyle(current[0]!).fontWeight).toBe('700');
      await expect(header.getByRole('group', { name: t('app.language') })).toBeVisible();
      await expect(header.queryByRole('button', { name: t('auth.signOut') })).toBeNull();
    },
  };
}

export const Guest: Story = {
  ...headerOf('/sign-in', ['auth.signIn']),
  decorators: [withSession({ me: null })],
};
export const Resident: Story = {
  ...headerOf('/account', ['complaint.mine', 'auth.account']),
  decorators: [withSession({ me: resident })],
};
