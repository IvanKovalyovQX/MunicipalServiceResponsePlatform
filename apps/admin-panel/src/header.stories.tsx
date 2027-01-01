import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { expect, userEvent, within } from 'storybook/test';
import { PanelPage, type PanelPageProps } from './panel-page.tsx';
import { person, texts } from './story-kit.tsx';

/** stage1-look-base AC-04: what every person has in the header. */
const meta: Meta = { title: 'Admin/Header', parameters: { header: true, forced: true } };
export default meta;
type Story = StoryObj;

function headerOf(props: Pick<PanelPageProps, 'person' | 'hasHelp'>, hasHelp: boolean): Story {
  return {
    render: (_args, { globals }) => (
      <MemoryRouter initialEntries={['/help']}>
        <PanelPage {...props} title={texts(globals)('help.title')}>
          {null}
        </PanelPage>
      </MemoryRouter>
    ),
    play: async ({ canvasElement, globals }) => {
      const t = texts(globals);
      const header = within(canvasElement.querySelector('header')!);
      const [name, ...links] = header.getAllByRole('link');
      await expect(name).toHaveAccessibleName(t('admin.name'));
      await expect(name!.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
      await expect(links.map(({ textContent }) => textContent)).toEqual(
        hasHelp ? [t('help.title')] : [],
      );
      if (hasHelp) await expect(getComputedStyle(links[0]!).fontWeight).toBe('700');
      await expect(header.getByRole('group', { name: t('app.language') })).toBeVisible();
      const signOut = header.queryByRole('button', { name: t('auth.signOut') });
      if (props.person) await expect(signOut).toBeVisible();
      else await expect(signOut).toBeNull();
    },
  };
}

export const BeforeSignIn = headerOf({}, false);
export const PlatformAdmin = headerOf({ person }, true);
export const WithoutAccess = headerOf({ person, hasHelp: false }, false);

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
