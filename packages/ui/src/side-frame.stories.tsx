import { createI18n, toLocale, useTranslation } from '@msrp/i18n';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect } from 'storybook/test';
import { AppName, Icon, LanguageSwitch, PageLayout, SideFrame, type IconName } from './index.ts';

const LINKS = [
  ['person', 'portal.home.title'],
  ['list', 'queue.title'],
  ['flag', 'queue.unrouted'],
  ['eye', 'queue.label.moderation'],
  ['inbox', 'portal.requests.title'],
  ['people', 'portal.staff.title'],
  ['help', 'help.title'],
] as const satisfies readonly (readonly [IconName, string])[];

/** stage1-look-frame: the shared part alone. It knows no roles and no addresses. */
function Frame({ person = true }: { person?: boolean }) {
  const { t, i18n } = useTranslation();
  const [language, setLanguage] = useState(toLocale(i18n.language));
  const header = (
    <SideFrame
      name={
        <a href="#first">
          <AppName>{t('portal.name')}</AppName>
        </a>
      }
      language={
        <LanguageSwitch label={t('app.language')} value={language} onChange={setLanguage} />
      }
      label={t('portal.menu')}
      menu={t('portal.menuButton')}
      place="here"
      person={person && <p>{t('portal.roles.PORTAL_ADMIN')}</p>}
    >
      {LINKS.map(([icon, text], index) => (
        <a key={text} href={`#${index}`} aria-current={index === 1 ? 'page' : undefined}>
          <Icon name={icon} />
          {t(text)}
        </a>
      ))}
    </SideFrame>
  );
  return (
    <PageLayout wide header={header} title={t('queue.title')} appName={t('portal.name')}>
      <a href="#in-page">{t('help.title')}</a>
    </PageLayout>
  );
}
const meta: Meta<typeof Frame> = {
  title: 'UI/Side frame',
  component: Frame,
  parameters: {
    header: true,
    forced: true,
    windows: [
      [1024, 768],
      [1280, 400],
    ],
  },
};
export default meta;
type Story = StoryObj<typeof Frame>;

export const Column: Story = {
  parameters: { focusAt: [[1280, 400]] },
  play: async ({ canvas, globals }) => {
    const { t } = createI18n(toLocale(String(globals.locale)));
    const current = canvas.getByRole('link', { current: 'page' });
    await expect(getComputedStyle(current)).toMatchObject({
      fontWeight: '700',
      backgroundColor: 'rgb(227, 240, 239)',
    });
    await expect(canvas.queryByRole('button', { name: t('portal.menuButton') })).toBeNull();
  },
};
export const ClosedOnPhone: Story = { parameters: { windowSize: { width: 360, height: 640 } } };
export const OpenOnPhone: Story = {
  parameters: { windowSize: { width: 360, height: 640 }, menu: 'open', focusAt: [[360, 400]] },
};
export const WithoutPerson: Story = { args: { person: false } };
