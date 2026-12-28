import { createI18n, toLocale, useTranslation } from '@msrp/i18n';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState, type ReactNode } from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';
import { StatusBadge } from './complaints/index.ts';
import {
  Actions,
  Alert,
  AppHeader,
  AppName,
  Button,
  LanguageSwitch,
  PageLayout,
  RadioGroup,
  SelectField,
  Stack,
  TextField,
} from './index.ts';

/** The shared parts together, in the states of spec 3.5 (stage1-look-base). */
const meta: Meta = { title: 'UI/Controls' };
export default meta;
type Story = StoryObj;

const onPress = fn();
const texts = (globals: Record<string, unknown>) => createI18n(toLocale(String(globals.locale))).t;
const LONG = '0123456789 '.repeat(12).trim();

function Buttons(state: { pending?: boolean; unavailable?: boolean }) {
  const { t } = useTranslation();
  return (
    <Actions>
      <Button {...state} onClick={onPress}>
        {t('auth.signIn')}
      </Button>
      <Button variant="secondary" {...state} onClick={onPress}>
        {t('common.cancel')}
      </Button>
      <Button variant="danger" {...state} onClick={onPress}>
        {t('account.delete')}
      </Button>
    </Actions>
  );
}

function Fields() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('olena@');
  const [password, setPassword] = useState('');
  const [day, setDay] = useState('2026-12-28');
  const [reason, setReason] = useState('');
  const [role, setRole] = useState('');
  const [kind, setKind] = useState('building');
  return (
    <Stack>
      <TextField
        label={t('field.email')}
        name="email"
        type="email"
        value={email}
        onChange={setEmail}
        error={t('fieldError.email')}
      />
      <TextField
        label={t('field.newPassword')}
        hint={t('field.passwordHint')}
        name="password"
        type="password"
        value={password}
        onChange={setPassword}
      />
      <TextField
        label={t('queue.filter.from')}
        name="day"
        type="date"
        value={day}
        onChange={setDay}
      />
      <TextField
        label={t('portal.requests.reason')}
        name="reason"
        multiline
        optional
        value={reason}
        onChange={setReason}
      />
      <SelectField
        label={t('portal.field.role')}
        name="role"
        placeholder={t('portal.field.rolePlaceholder')}
        options={[
          { value: 'EXECUTOR', label: t('portal.roles.EXECUTOR') },
          { value: 'LONG', label: LONG },
        ]}
        value={role}
        onChange={setRole}
      />
      <RadioGroup
        label={t('object.type')}
        name="kind"
        options={[
          { value: 'building', label: t('objects.building') },
          { value: 'street', label: t('objects.street') },
        ]}
        value={kind}
        onChange={setKind}
      />
    </Stack>
  );
}

const Part = ({ children }: { children: ReactNode }) => <section>{children}</section>;

function Everything() {
  const { t, i18n } = useTranslation();
  return (
    <PageLayout
      header={
        <AppHeader
          name={
            <a href="#first">
              <AppName>{t('app.name')}</AppName>
            </a>
          }
        >
          <LanguageSwitch
            label={t('app.language')}
            value={toLocale(i18n.language)}
            onChange={onPress}
          />
        </AppHeader>
      }
      title={t('queue.title')}
      appName={t('app.name')}
    >
      <Actions>
        <StatusBadge status="OPEN" />
        <StatusBadge status="IN_PROGRESS" />
        <StatusBadge status="CLOSED" />
        <StatusBadge status="REJECTED" />
      </Actions>
      <Part>
        <Buttons />
      </Part>
      <Part>
        <Buttons pending />
      </Part>
      <Part>
        <Buttons unavailable />
      </Part>
      <Alert kind="error">{t('problem.temporary')}</Alert>
      <Alert kind="info">{t('link.missing')}</Alert>
      <Fields />
    </PageLayout>
  );
}

const colours = (element: Element) => {
  const { color, backgroundColor, borderTopColor } = getComputedStyle(element);
  return { color, backgroundColor, borderTopColor };
};

/** AC-02: colours, sizes and the states of buttons and fields. */
export const AllParts: Story = {
  parameters: { hover: true, forced: true, header: true },
  render: () => <Everything />,
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const canvas = within(canvasElement);
    onPress.mockClear();
    const named = (name: string) => canvas.getAllByRole('button', { name });
    const [main, waiting, unavailable] = named(t('auth.signIn'));
    const [secondary] = named(t('common.cancel'));
    const [danger] = named(t('account.delete'));
    if (!main || !waiting || !unavailable || !secondary || !danger) throw new Error('No buttons');
    await expect(colours(main)).toMatchObject({
      color: 'rgb(255, 255, 255)',
      backgroundColor: 'rgb(11, 92, 102)',
    });
    await expect(colours(secondary)).toEqual({
      color: 'rgb(17, 37, 44)',
      backgroundColor: 'rgb(255, 255, 255)',
      borderTopColor: 'rgb(111, 131, 138)',
    });
    await expect(colours(danger)).toMatchObject({
      color: 'rgb(255, 255, 255)',
      backgroundColor: 'rgb(155, 44, 28)',
    });
    // AC-NFR-01: the language switch has the edge of the other controls, not the paler one of lines.
    const languages = canvas.getByRole('group', { name: t('app.language') });
    const choices = within(languages).getAllByRole('button');
    await expect(choices).toHaveLength(2);
    for (const choice of choices) {
      await expect(colours(choice).borderTopColor).toBe('rgb(111, 131, 138)');
    }
    for (const [button, cursor] of [
      [waiting, 'progress'],
      [unavailable, 'not-allowed'],
    ] as const) {
      await expect(getComputedStyle(button)).toMatchObject({ opacity: '0.6', cursor });
      await userEvent.click(button);
      await expect(button).toHaveFocus();
    }
    await expect(onPress).not.toHaveBeenCalled();
    await userEvent.click(main);
    await expect(onPress).toHaveBeenCalledOnce();

    const email = canvas.getByLabelText(t('field.email'));
    await expect(email).toHaveAccessibleDescription(t('fieldError.email'));
    await expect(getComputedStyle(email).boxShadow).toContain('inset');
    await expect(colours(email).borderTopColor).toBe('rgb(155, 44, 28)');
    const password = canvas.getByLabelText(t('field.newPassword'));
    await expect(password).toHaveAccessibleDescription(t('field.passwordHint'));
    await expect(colours(password).borderTopColor).toBe('rgb(111, 131, 138)');
  },
};

/** AC-02: a long text ends before the arrow of the list. */
export const LongChoice: Story = {
  render: () => <Fields />,
  play: async ({ canvasElement, globals }) => {
    const select = within(canvasElement).getByLabelText(texts(globals)('portal.field.role'));
    await userEvent.selectOptions(select, 'LONG');
    const arrow = select.parentElement!.querySelector('svg')!.getBoundingClientRect();
    const { right } = select.getBoundingClientRect();
    await expect(right - Number.parseFloat(getComputedStyle(select).paddingRight)).toBeLessThan(
      arrow.left,
    );
    await expect(arrow.right).toBeLessThan(right);
  },
};
