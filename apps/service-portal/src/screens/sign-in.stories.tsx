import { useTranslation } from '@msrp/i18n';
import { ForgotPasswordScreen, SetPasswordScreen } from '@msrp/ui/app';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Link } from 'react-router';
import { expect, fn, userEvent, within } from 'storybook/test';
import { PortalHeader } from '../portal-page.tsx';
import { expectHelp, failsWith, inRouter, texts, unavailable } from '../story-kit.tsx';
import { SignInScreen } from './sign-in-screen.tsx';
import { RecoveryCodesScreen, SetupScreen, VerifyScreen } from './two-factor-screens.tsx';

const meta: Meta = {
  title: 'Portal/Sign in',
  decorators: [inRouter],
  parameters: { path: '/sign-in', card: true },
  // The pages after the password and those for a new password have no such link.
  afterEach: ({ globals, canvasElement }) =>
    expectHelp(
      globals,
      canvasElement.querySelector('main a[href="/request-access"]') ? 'staff-access' : undefined,
    ),
};
export default meta;
type Story = StoryObj;
type Play = NonNullable<Story['play']>;

const done = () => Promise.resolve();
const onCode = fn(done);
const onSaved = fn(done);

export const SignIn: Story = { render: () => <SignInScreen onSubmit={done} /> };
export const SessionExpired: Story = {
  render: () => <SignInScreen notice="expired" hasWork onSubmit={done} />,
};
export const StepExpired: Story = {
  render: () => <SignInScreen notice="step-expired" onSubmit={done} />,
};
export const SetupNotFinished: Story = {
  render: () => <SignInScreen notice="codes-lost" onSubmit={done} />,
};
export const WrongPassword: Story = {
  render: () => <SignInScreen onSubmit={failsWith(401, 'INVALID_CREDENTIALS')} />,
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText(t('field.email')), 'ex-a@example.test');
    await userEvent.type(canvas.getByLabelText(t('field.password')), 'wrong{Enter}');
    await expect(await canvas.findByRole('alert')).toHaveTextContent(t('problem.credentials'));
  },
};

export const SigningIn: Story = {
  render: () => <SignInScreen onSubmit={() => new Promise(() => undefined)} />,
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText(t('field.email')), 'ex-a@example.test');
    await userEvent.type(canvas.getByLabelText(t('field.password')), 'waiting{Enter}');
    const form = within(canvasElement.querySelector('form')!);
    await expect(form.getByRole('button')).toHaveAttribute('aria-disabled', 'true');
  },
};

const secret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
const setup = {
  status: 'ready',
  data: {
    secret,
    otpauthUri: `otpauth://totp/MSRP:ex-a%40example.test?secret=${secret}&issuer=MSRP`,
  },
} as const;

/** AC-44: QR code and the same key as text. */
export const Setup: Story = {
  parameters: { forced: true },
  render: () => <SetupScreen setup={setup} onSubmit={onCode} />,
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    onCode.mockClear();
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('img', { name: t('portal.setup.qr') })).toBeVisible();
    await expect(canvas.getByText(secret)).toBeVisible();
    const code = canvas.getByLabelText(t('portal.setup.code'));
    await expect(code).toHaveAttribute('autocomplete', 'one-time-code');
    await userEvent.click(code);
    await userEvent.paste('123 456');
    await userEvent.keyboard('{Enter}');
    await expect(onCode.mock.calls).toEqual([['123456']]);
  },
};
export const SetupLoading: Story = {
  render: () => <SetupScreen setup={{ status: 'loading' }} onSubmit={done} />,
};
export const SetupUnavailable: Story = {
  render: () => <SetupScreen setup={unavailable} onSubmit={done} />,
};

const enterCode = (value: string): Play =>
  async function play({ canvasElement, globals }) {
    const code = within(canvasElement).getByLabelText(texts(globals)('portal.setup.code'));
    await userEvent.type(code, `${value}{Enter}`);
  };

export const SetupWrongCode: Story = {
  render: () => <SetupScreen setup={setup} onSubmit={failsWith(401, 'INVALID_CREDENTIALS')} />,
  play: async (context) => {
    await enterCode('000000')(context);
    const alert = await within(context.canvasElement).findByRole('alert');
    await expect(alert).toHaveTextContent(texts(context.globals)('portal.setup.wrongCode'));
  },
};

const codes = Array.from({ length: 10 }, (_, index) => `k7mq-${index}x2p-9dfr`);

/** AC-44: the portal does not open until the codes are marked as saved. */
export const RecoveryCodes: Story = {
  render: () => <RecoveryCodesScreen codes={codes} onSaved={onSaved} />,
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    onSaved.mockClear();
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole('listitem')).toHaveLength(10);
    await userEvent.click(canvas.getByRole('button', { name: t('portal.codes.submit') }));
    const saved = canvas.getByRole('checkbox');
    await expect(saved).toHaveFocus();
    await expect(saved).toHaveAccessibleDescription(t('portal.codes.savedError'));
    await expect(onSaved).not.toHaveBeenCalled();
  },
};
export const RecoveryCodesSaved: Story = {
  ...RecoveryCodes,
  play: async ({ canvasElement, globals }) => {
    onSaved.mockClear();
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('checkbox'));
    const name = texts(globals)('portal.codes.submit');
    await userEvent.click(canvas.getByRole('button', { name }));
    await expect(onSaved).toHaveBeenCalledOnce();
  },
};

export const Verify: Story = {
  render: () => <VerifyScreen onSubmit={onCode} />,
  play: async (context) => {
    onCode.mockClear();
    await enterCode('12345')(context);
    const t = texts(context.globals);
    const code = within(context.canvasElement).getByLabelText(t('portal.setup.code'));
    await expect(code).toHaveAccessibleDescription(
      `${t('portal.setup.codeHint')} ${t('fieldError.code')}`,
    );
    await expect(onCode).not.toHaveBeenCalled();
  },
};
/** AC-48 */
export const VerifyWithRecoveryCode: Story = {
  render: () => <VerifyScreen onSubmit={onCode} />,
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    onCode.mockClear();
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: t('portal.verify.useRecovery') }));
    const field = canvas.getByLabelText(t('portal.verify.recoveryCode'));
    await userEvent.type(field, `${codes[0]}{Enter}`);
    await expect(onCode.mock.calls).toEqual([[{ recoveryCode: codes[0] }]]);
  },
};
/** AC-49 */
export const VerifyLimited: Story = {
  render: () => <VerifyScreen onSubmit={failsWith(429, 'RATE_LIMITED', { retryAfter: 600 })} />,
  play: async (context) => {
    await enterCode('000000')(context);
    await expect(await within(context.canvasElement).findByRole('alert')).toHaveTextContent('10');
  },
};

function Password({ forgot = false, refused = false }: { forgot?: boolean; refused?: boolean }) {
  const { t } = useTranslation();
  const frame = {
    header: <PortalHeader />,
    appName: t('portal.name'),
    signIn: <Link to="/sign-in">{t('auth.signIn')}</Link>,
  };
  if (forgot) return <ForgotPasswordScreen {...frame} onSubmit={done} />;
  return (
    <SetPasswordScreen
      {...frame}
      title={t('recovery.newTitle')}
      token="token"
      newLink={<Link to="/forgot-password">{t('link.getNew')}</Link>}
      onSubmit={refused ? failsWith(400, 'TOKEN_INVALID') : done}
    />
  );
}
export const ForgotPassword: Story = { render: () => <Password forgot /> };
export const SetPassword: Story = { render: () => <Password /> };
/** AC-42 */
export const SetPasswordLinkInvalid: Story = {
  render: () => <Password refused />,
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText(t('field.newPassword')), 'Quiet-Meadow-2026{Enter}');
    await expect(
      await canvas.findByRole('heading', { name: t('link.invalidTitle') }),
    ).toHaveFocus();
  },
};
