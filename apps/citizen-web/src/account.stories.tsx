import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { toLocale, useTranslation } from '@msrp/i18n';
import { ForgotPasswordScreen, Loaded, SetPasswordScreen, type Loadable } from '@msrp/ui/app';
import { ApiError } from '@msrp/ui/http';
import { Link } from 'react-router';
import { AccountDeletedScreen, AccountScreen } from './account-screen.tsx';
import { SiteHeader, SitePage } from './site-header.tsx';
import { failsWith, inRouter, resident, texts, withSession } from './story-kit.tsx';

const meta: Meta = { title: 'Citizen/Account', decorators: [withSession({}), inRouter] };
export default meta;
type Story = StoryObj;
type Play = NonNullable<Story['play']>;

const done = () => Promise.resolve();
const onDelete = fn(done);

export const Account: Story = {
  parameters: { card: false },
  render: () => <AccountScreen me={resident} onSignOut={done} onDelete={onDelete} />,
};

const openDialog: Play = async ({ canvasElement, globals }) => {
  const canvas = within(canvasElement);
  await userEvent.click(canvas.getByRole('button', { name: texts(globals)('account.delete') }));
};

/** Word for word from spec 4.11. */
const DELETION_TEXT = {
  uk: 'Ваші дані буде видалено назавжди, а на всіх пристроях буде виконано вихід. Подані вами звернення залишаться разом із текстом і файлами, але більше не будуть пов’язані з вами. Робота над ними триватиме, проте ви не отримуватимете листів про них і не зможете відкрити їх повторно. Скасувати це неможливо.',
  en: 'Your data will be erased for good and you will be signed out on every device. Complaints you have submitted will stay, with their text and files, but will no longer be linked to you. Work on them will continue, but you will not get emails about them or be able to reopen them. This cannot be undone.',
};
/** stage1-complaints AC-72 PRV-07: what happens to the complaints. */
export const DeleteDialog: Story = {
  ...Account,
  play: async (context) => {
    await openDialog(context);
    const text = DELETION_TEXT[toLocale(String(context.globals.locale))];
    await expect(within(context.canvasElement).getByRole('dialog')).toHaveTextContent(text);
  },
};

/** AC-30 */
export const DeleteCancelled: Story = {
  ...Account,
  play: async (context) => {
    onDelete.mockClear();
    await openDialog(context);
    const t = texts(context.globals);
    const canvas = within(context.canvasElement);
    const dialog = within(canvas.getByRole('dialog'));
    await userEvent.click(dialog.getByRole('button', { name: t('common.cancel') }));
    await expect(canvas.queryByRole('dialog')).not.toBeInTheDocument();
    await expect(onDelete).not.toHaveBeenCalled();
    await expect(canvas.getByRole('button', { name: t('account.delete') })).toHaveFocus();
    await expect(canvas.getByText(resident.email)).toBeVisible();
  },
};

const confirmDeletion: Play = async (context) => {
  await openDialog(context);
  const dialog = within(within(context.canvasElement).getByRole('dialog'));
  const name = texts(context.globals)('account.delete');
  await userEvent.click(dialog.getByRole('button', { name }));
};

export const DeleteConfirmed: Story = {
  ...Account,
  play: async (context) => {
    onDelete.mockClear();
    await confirmDeletion(context);
    await expect(onDelete).toHaveBeenCalledOnce();
  },
};
export const DeleteFailed: Story = {
  render: () => (
    <AccountScreen
      me={resident}
      onSignOut={done}
      onDelete={failsWith(503, 'SERVICE_UNAVAILABLE')}
    />
  ),
  play: async (context) => {
    await confirmDeletion(context);
    const dialog = within(context.canvasElement).getByRole('dialog');
    await expect(await within(dialog).findByRole('alert')).toBeVisible();
  },
};
export const Deleted: Story = {
  parameters: { card: false },
  decorators: [withSession({ me: null })],
  render: () => <AccountDeletedScreen />,
};

function Waiting({ value }: { value: Loadable<never> }) {
  const { t } = useTranslation();
  return (
    <SitePage title={t('auth.account')}>
      <Loaded value={value}>{() => null}</Loaded>
    </SitePage>
  );
}
export const AccountLoading: Story = {
  parameters: { card: false },
  render: () => <Waiting value={{ status: 'loading' }} />,
};
export const AccountUnavailable: Story = {
  parameters: { card: false },
  render: () => (
    <Waiting
      value={{ status: 'error', error: new ApiError(502, undefined), retry: () => undefined }}
    />
  ),
};

type SetPassword = Parameters<typeof SetPasswordScreen>[0]['onSubmit'];

function Recovery({ onSubmit, token }: { onSubmit?: SetPassword; token?: string }) {
  const { t } = useTranslation();
  const frame = {
    header: <SiteHeader />,
    appName: t('app.name'),
    signIn: <Link to="/sign-in">{t('auth.signIn')}</Link>,
  };
  if (!onSubmit) return <ForgotPasswordScreen {...frame} onSubmit={done} />;
  return (
    <SetPasswordScreen
      {...frame}
      title={t('recovery.newTitle')}
      token={token}
      newLink={<Link to="/forgot-password">{t('link.getNew')}</Link>}
      onSubmit={onSubmit}
    />
  );
}
const asGuest = [withSession({ me: null })];

export const ForgotPassword: Story = {
  parameters: { card: true },
  decorators: asGuest,
  render: () => <Recovery />,
};
/** AC-12: the message does not say whether the account exists. */
export const RecoveryRequested: Story = {
  parameters: { card: true },
  ...ForgotPassword,
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText(t('field.email')), 'nobody@example.test{Enter}');
    await expect(
      await canvas.findByRole('heading', { name: t('recovery.sentTitle') }),
    ).toHaveFocus();
  },
};

const setPassword: Play = async ({ canvasElement, globals }) => {
  const field = within(canvasElement).getByLabelText(texts(globals)('field.newPassword'));
  await userEvent.type(field, 'New-Harbor-2026!{Enter}');
};
export const NewPassword: Story = {
  parameters: { card: true },
  decorators: asGuest,
  render: () => <Recovery token="token" onSubmit={done} />,
};
export const NewPasswordSaved: Story = {
  parameters: { card: true },
  ...NewPassword,
  play: async (context) => {
    await setPassword(context);
    const name = texts(context.globals)('recovery.doneTitle');
    await expect(await within(context.canvasElement).findByRole('heading', { name })).toHaveFocus();
  },
};
/** AC-14 */
export const RecoveryLinkInvalid: Story = {
  parameters: { card: true },
  decorators: asGuest,
  render: () => <Recovery token="token" onSubmit={failsWith(400, 'TOKEN_INVALID')} />,
  play: async (context) => {
    await setPassword(context);
    const name = texts(context.globals)('link.invalidTitle');
    await expect(await within(context.canvasElement).findByRole('heading', { name })).toHaveFocus();
  },
};
export const NewPasswordWithoutLink: Story = {
  parameters: { card: true },
  decorators: asGuest,
  render: () => <Recovery onSubmit={done} />,
};
