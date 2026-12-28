import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within, waitFor } from 'storybook/test';
import { CheckEmailScreen, ConfirmEmailScreen, RegisterScreen } from './register-screens.tsx';
import { failsWith, inRouter, texts } from './story-kit.tsx';

const meta: Meta = {
  title: 'Citizen/Registration',
  decorators: [inRouter],
  parameters: { card: true },
};
export default meta;
type Story = StoryObj;
type Play = NonNullable<Story['play']>;

const done = () => Promise.resolve();
const onConfirm = fn(() => Promise.resolve('/cities/a/districts/b'));

const register = (password: string): Play =>
  async function play({ canvasElement, globals }) {
    const t = texts(globals);
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText(t('field.email')), 'olena@example.test');
    await userEvent.type(canvas.getByLabelText(t('field.password')), `${password}{Enter}`);
  };

export const Register: Story = {
  render: () => <RegisterScreen returnTo="/" onSubmit={done} />,
  play: async ({ canvasElement, globals }) => {
    const password = within(canvasElement).getByLabelText(texts(globals)('field.password'));
    await expect(password).toHaveAttribute('autocomplete', 'new-password');
  },
};

export const Registering: Story = {
  render: () => <RegisterScreen returnTo="/" onSubmit={() => new Promise(() => undefined)} />,
  play: async (context) => {
    await register('Quiet-Meadow-2026')(context);
    const form = within(context.canvasElement.querySelector('form')!);
    await expect(form.getByRole('button')).toHaveAttribute('aria-disabled', 'true');
  },
};

/** AC-02: the reason is at the password field, and the email stays. */
export const PasswordTooShort: Story = {
  render: () => <RegisterScreen returnTo="/" onSubmit={done} />,
  play: async (context) => {
    await register('elevenchars')(context);
    const t = texts(context.globals);
    const canvas = within(context.canvasElement);
    const password = canvas.getByLabelText(t('field.password'));
    await expect(password).toHaveFocus();
    await expect(password).toHaveAccessibleDescription(
      `${t('field.passwordHint')} ${t('fieldError.passwordShort')}`,
    );
    await expect(canvas.getByLabelText(t('field.email'))).toHaveValue('olena@example.test');
  },
};

/** AC-02: refused by the server. */
export const PasswordTooCommon: Story = {
  render: () => (
    <RegisterScreen
      returnTo="/"
      onSubmit={failsWith(422, 'PASSWORD_REJECTED', {
        errors: [{ field: 'password', reason: 'COMMON_PASSWORD' }],
      })}
    />
  ),
  play: async (context) => {
    await register('passwordpassword')(context);
    const t = texts(context.globals);
    const canvas = within(context.canvasElement);
    const password = canvas.getByLabelText(t('field.password'));
    await waitFor(() =>
      expect(password).toHaveAccessibleDescription(
        expect.stringContaining(t('fieldError.COMMON_PASSWORD')),
      ),
    );
    await expect(password).toHaveFocus();
    await expect(canvas.getByLabelText(t('field.email'))).toHaveValue('olena@example.test');
  },
};

export const RegisterUnavailable: Story = {
  render: () => <RegisterScreen returnTo="/" onSubmit={failsWith(503, 'SERVICE_UNAVAILABLE')} />,
  play: async (context) => {
    await register('Sunny-Harbor-2026')(context);
    await expect(await within(context.canvasElement).findByRole('alert')).toBeVisible();
  },
};

export const CheckEmail: Story = {
  render: () => <CheckEmailScreen returnTo="/" email="olena@example.test" onResend={done} />,
};
export const SentAgain: Story = {
  ...CheckEmail,
  play: async ({ canvasElement, globals }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', { name: texts(globals)('confirm.sendAgain') }),
    );
    await expect(await canvas.findByRole('status')).toBeVisible();
  },
};
export const SendAgainLimited: Story = {
  render: () => (
    <CheckEmailScreen
      returnTo="/"
      email="olena@example.test"
      onResend={failsWith(429, 'RATE_LIMITED', { retryAfter: 3600 })}
    />
  ),
  play: async ({ canvasElement, globals }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', { name: texts(globals)('confirm.sendAgain') }),
    );
    await expect(await canvas.findByRole('alert')).toHaveTextContent('60');
  },
};
export const NewLinkWithoutAddress: Story = {
  render: () => <CheckEmailScreen returnTo="/" onResend={done} />,
};

/** AC-03, AC-79: opening the page sends nothing. */
export const Confirm: Story = {
  render: () => <ConfirmEmailScreen token="token" onSubmit={onConfirm} />,
  play: async () => {
    await expect(onConfirm).not.toHaveBeenCalled();
  },
};

const enterPassword: Play = async ({ canvasElement, globals }) => {
  const password = within(canvasElement).getByLabelText(texts(globals)('field.password'));
  await userEvent.type(password, 'Sunny-Harbor-2026{Enter}');
};

/** AC-25: sign-in leads back to the page where registration started. */
export const Confirmed: Story = {
  ...Confirm,
  play: async (context) => {
    onConfirm.mockClear();
    await enterPassword(context);
    const t = texts(context.globals);
    const canvas = within(context.canvasElement);
    await expect(
      await canvas.findByRole('heading', { name: t('confirm.doneTitle') }),
    ).toHaveFocus();
    await expect(onConfirm.mock.calls).toEqual([['token', 'Sunny-Harbor-2026']]);
    await expect(
      within(canvas.getByRole('main')).getByRole('link', { name: t('auth.signIn') }),
    ).toHaveAttribute('href', '/sign-in?returnTo=%2Fcities%2Fa%2Fdistricts%2Fb');
  },
};
export const ConfirmWrongPassword: Story = {
  render: () => (
    <ConfirmEmailScreen
      token="token"

      onSubmit={failsWith(401, 'INVALID_CREDENTIALS')}
    />
  ),
  play: async (context) => {
    await enterPassword(context);
    const alert = await within(context.canvasElement).findByRole('alert');
    await expect(alert).toHaveTextContent(texts(context.globals)('confirm.wrongPassword'));
  },
};
/** AC-04 */
export const ConfirmLinkInvalid: Story = {
  render: () => <ConfirmEmailScreen token="token" onSubmit={failsWith(400, 'TOKEN_INVALID')} />,
  play: async (context) => {
    await enterPassword(context);
    const t = texts(context.globals);
    const canvas = within(context.canvasElement);
    await expect(
      await canvas.findByRole('heading', { name: t('link.invalidTitle') }),
    ).toHaveFocus();
    await expect(canvas.getByRole('link', { name: t('link.getNew') })).toHaveAttribute(
      'href',
      '/check-email',
    );
  },
};
export const ConfirmWithoutLink: Story = {
  render: () => <ConfirmEmailScreen token={undefined} onSubmit={onConfirm} />,
};
