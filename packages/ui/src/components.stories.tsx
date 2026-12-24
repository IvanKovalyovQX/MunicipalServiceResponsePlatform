import { useTranslation } from '@msrp/i18n';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';
import { AppHeader, LanguageSwitch, LinkList, MapLegend, StateMessage } from './index.ts';
import type { LanguageCode } from './index.ts';

const meta: Meta = { title: 'UI/Components' };
export default meta;
type Story = StoryObj;

const onRetry = fn();

function Header() {
  const { t } = useTranslation();
  const [language, setLanguage] = useState<LanguageCode>('uk');
  return (
    <AppHeader name={t('app.name')}>
      <LanguageSwitch label={t('app.language')} value={language} onChange={setLanguage} />
    </AppHeader>
  );
}

export const HeaderWithLanguages: Story = {
  render: () => <Header />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const english = canvas.getByRole('button', { name: /English/ });
    await userEvent.tab();
    await userEvent.tab();
    await expect(english).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect(english).toHaveAttribute('aria-pressed', 'true');
    await expect(canvas.getByRole('button', { name: /Українська/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  },
};

function Message({ kind }: { kind: 'loading' | 'empty' | 'error' }) {
  const { t } = useTranslation();
  const action = { label: t('state.retry'), onClick: onRetry };
  return (
    <StateMessage
      kind={kind}
      text={t(`state.${kind}`)}
      action={kind === 'error' ? action : undefined}
    />
  );
}

export const Loading: Story = { render: () => <Message kind="loading" /> };
export const Empty: Story = { render: () => <Message kind="empty" /> };
export const Failed: Story = {
  render: () => <Message kind="error" />,
  play: async ({ canvasElement }) => {
    onRetry.mockClear();
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('alert')).toBeVisible();
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    await expect(onRetry).toHaveBeenCalledOnce();
  },
};

export const Links: Story = {
  render: () => (
    <LinkList
      label="Districts"
      items={['Подільський район', 'Печерський район'].map((name) => ({
        id: name,
        link: <a href="#district">{name}</a>,
      }))}
    />
  ),
};

function Legend() {
  const { t } = useTranslation();
  return (
    <MapLegend
      label={t('district.legend')}
      items={[
        { colour: '#c4a78b', text: t('objects.building') },
        { colour: '#a8cc9c', text: t('objects.area') },
      ]}
    />
  );
}
export const LegendItems: Story = { render: () => <Legend /> };
