import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { expect, within } from 'storybook/test';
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
