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

const boxOf = (element: Element | null | undefined) => element!.getBoundingClientRect();

/** stage1-look-map AC-01: the rows and the height. The language comes before the links. */
async function expectRows(root: HTMLElement) {
  const header = root.querySelector('header')!;
  const { height } = boxOf(header);
  const [name, language, ...links] = [...header.querySelectorAll('a, fieldset')];
  await expect(language).toHaveProperty('tagName', 'FIELDSET');
  const middle = (element: Element | undefined) => (boxOf(element).top + boxOf(element).bottom) / 2;
  const rows = new Set([name, language, ...links].map((it) => Math.round(middle(it) / 10)));
  if (innerWidth >= 768) {
    await expect(rows.size).toBe(1);
    await expect(boxOf(language).left).toBeGreaterThan(innerWidth / 2);
    await expect(boxOf(links[0]).left).toBeGreaterThanOrEqual(boxOf(language).right);
    return;
  }
  await expect(height).toBeLessThanOrEqual(innerWidth >= 360 ? 115 : 170);
  await expect(rows.size).toBeLessThanOrEqual(innerWidth >= 360 ? 2 : 3);
  if (innerWidth < 360) return;
  await expect(Math.abs(middle(name) - middle(language))).toBeLessThan(3);
  if (links.length > 1) await expect(boxOf(links[0]).top).toBeGreaterThan(boxOf(name).bottom - 3);
}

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
        await expect(boxOf(link).height).toBeGreaterThanOrEqual(44);
        const icon = link.querySelector('svg');
        await expect(icon).toHaveAttribute('data-icon', LINKS[names[index]!]);
        await expect(icon).toHaveAttribute('aria-hidden', 'true');
        // stage1-look-map AC-01: on a phone the links are words only.
        await expect(icon!.checkVisibility()).toBe(innerWidth >= 768);
      }
      const current = links.filter((link) => link.ariaCurrent === 'page');
      await expect(current.map((link) => link.getAttribute('href'))).toEqual([at]);
      await expect(getComputedStyle(current[0]!).fontWeight).toBe('700');
      await expect(header.getByRole('group', { name: t('app.language') })).toBeVisible();
      await expect(header.queryByRole('button', { name: t('auth.signOut') })).toBeNull();
      await expectRows(canvasElement);
    },
  };
}

const guest = headerOf('/sign-in', ['auth.signIn']);
const signedIn = headerOf('/account', ['complaint.mine', 'auth.account']);
const at = (width: number) => ({ windowSize: { width, height: 640 } });

export const Guest: Story = { ...guest, decorators: [withSession({ me: null })] };
export const GuestOnPhone: Story = { ...Guest, parameters: at(360) };
export const GuestOnNarrowPhone: Story = { ...Guest, parameters: at(320) };
export const Resident: Story = { ...signedIn, decorators: [withSession({ me: resident })] };
export const ResidentOnPhone: Story = {
  ...Resident,
  // Two rows of links and words also with larger text spacing.
  parameters: { ...at(360), windows: [[360, 640]] },
};
export const ResidentOnNarrowPhone: Story = { ...Resident, parameters: at(320) };
