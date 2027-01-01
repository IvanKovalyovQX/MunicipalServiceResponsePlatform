import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';
import { SignInScreen } from './sign-in-screen.tsx';
import { failsWith, inRouter, texts } from './story-kit.tsx';

const onSubmit = fn(() => Promise.resolve());

const meta: Meta<typeof SignInScreen> = {
  title: 'Citizen/Sign in',
  component: SignInScreen,
  decorators: [inRouter],
  parameters: { card: true, header: true },
  args: { returnTo: '/cities/a/districts/b', googleEnabled: true, onSubmit },
};
export default meta;
type Story = StoryObj<typeof SignInScreen>;
type Play = NonNullable<Story['play']>;

const signIn: Play = async ({ canvasElement, globals }) => {
  const t = texts(globals);
  const form = within(canvasElement.querySelector('form')!);
  await userEvent.type(form.getByLabelText(t('field.email')), ' olena@example.test');
  await userEvent.type(form.getByLabelText(t('field.password')), 'Sunny-Harbor-2026{Enter}');
};

/** stage1-look-map AC-NFR-02: the frame of the focus also on a low phone window. */
export const WithGoogle: Story = {
  parameters: { focusAt: [[360, 480]] },
  // stage3-city-language AC-03: the address carries the choice, and not the language shown.
  beforeEach: ({ globals }) => {
    localStorage.setItem('msrp.locale', String(globals.locale));
    return () => localStorage.removeItem('msrp.locale');
  },
  play: async (context) => {
    const { canvasElement, globals } = context;
    onSubmit.mockClear();
    const google = within(canvasElement).getByRole('link', { name: texts(globals)('auth.google') });
    await expect(google).toHaveAttribute(
      'href',
      `/api/v1/auth/google?returnTo=%2Fcities%2Fa%2Fdistricts%2Fb&locale=${globals.locale}`,
    );
    await signIn(context);
    await expect(onSubmit).toHaveBeenCalledWith({
      email: 'olena@example.test',
      password: 'Sunny-Harbor-2026',
    });
  },
};

/** What can be used or tells the ways apart, from the top of the page. */
const inOrder = (page: HTMLElement) =>
  [...page.querySelectorAll('main :is(a, button, input, p)')].map((element) =>
    element instanceof HTMLInputElement ? element.name : element.textContent,
  );

/** stage1-look-base AC-06: Google first, then by email, Diia last of the ways. */
export const OrderOfTheWays: Story = {
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    await expect(inOrder(canvasElement)).toEqual([
      ...[t('auth.google'), t('auth.orByEmail'), 'email', 'password', t('auth.signIn')],
      ...[t('auth.diia'), t('auth.noAccount'), t('auth.forgot')],
    ]);
    const status = within(canvasElement).getByRole('status');
    await expect(status.previousElementSibling).toHaveTextContent(t('auth.diia'));
  },
};

/** stage1-look-base AC-06: whether Google is there is known only after the page has opened. */
export const GoogleArrivesLate: Story = {
  render: function Render(args) {
    const [googleEnabled, setEnabled] = useState(false);
    return (
      <div onKeyUp={({ key }) => key === '@' && setEnabled(true)}>
        <SignInScreen {...args} googleEnabled={googleEnabled} />
      </div>
    );
  },
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const canvas = within(canvasElement);
    const email = canvas.getByLabelText(t('field.email'));
    await expect(canvas.queryByRole('link', { name: t('auth.google') })).toBeNull();
    await userEvent.type(email, 'olena@example.test');
    await expect(canvas.getByRole('link', { name: t('auth.google') })).toBeVisible();
    await expect(email).toBeInTheDocument();
    await expect(email).toHaveFocus();
    await expect(email).toHaveValue('olena@example.test');
  },
};

/** AC-22: the provider is not configured. */
export const WithoutGoogle: Story = {
  args: { googleEnabled: false },
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole('link', { name: t('auth.google') })).not.toBeInTheDocument();
    await expect(canvas.getByRole('button', { name: t('auth.diia') })).toBeVisible();
    // stage1-look-base AC-06: nothing to divide, and the page starts with the email.
    await expect(inOrder(canvasElement)).toEqual([
      ...['email', 'password', t('auth.signIn')],
      ...[t('auth.diia'), t('auth.noAccount'), t('auth.forgot')],
    ]);
  },
};

/** AC-23 */
export const DiiaComingSoon: Story = {
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    onSubmit.mockClear();
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: t('auth.diia') }));
    await expect(canvas.getByRole('status')).toHaveTextContent(t('auth.diiaSoon'));
    await expect(onSubmit).not.toHaveBeenCalled();
  },
};

export const EmptyFields: Story = {
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const canvas = within(canvasElement.querySelector('form')!);
    await userEvent.click(canvas.getByRole('button'));
    const email = canvas.getByLabelText(t('field.email'));
    await expect(email).toHaveFocus();
    await expect(email).toHaveAccessibleDescription(t('fieldError.REQUIRED'));
  },
};

const failure = (key: 'auth.refused' | 'problem.temporary'): Play =>
  async function play(context) {
    await signIn(context);
    const alert = await within(context.canvasElement).findByRole('alert');
    await expect(alert).toHaveTextContent(texts(context.globals)(key));
  };

/** AC-06: everybody gets the same message, so it also helps with a new account. */
export const WrongPassword: Story = {
  args: { onSubmit: failsWith(401, 'INVALID_CREDENTIALS') },
  play: async (context) => {
    await failure('auth.refused')(context);
    const name = texts(context.globals)('auth.confirmAgain');
    const alert = within(within(context.canvasElement).getByRole('alert'));
    await expect(alert.getByRole('link', { name })).toHaveAttribute(
      'href',
      '/check-email?returnTo=%2Fcities%2Fa%2Fdistricts%2Fb',
    );
  },
};
/** AC-NFR-10: identity-service is down. */
export const TemporaryError: Story = {
  args: { onSubmit: failsWith(502, 'UPSTREAM_UNAVAILABLE') },
  play: failure('problem.temporary'),
};
export const TooManyAttempts: Story = {
  args: { onSubmit: failsWith(429, 'RATE_LIMITED', { retryAfter: 900 }) },
  play: async (context) => {
    await signIn(context);
    const alert = await within(context.canvasElement).findByRole('alert');
    await expect(alert).toHaveTextContent('15');
  },
};
export const Submitting: Story = {
  args: { onSubmit: () => new Promise(() => undefined) },
  play: async (context) => {
    await signIn(context);
    const form = within(context.canvasElement.querySelector('form')!);
    await expect(form.getByRole('button')).toHaveAttribute('aria-disabled', 'true');
  },
};

export const GoogleFailed: Story = { args: { notice: 'google-failed' } };
export const GoogleAddressUnverified: Story = { args: { notice: 'google-unverified' } };
export const SignInAgainToDelete: Story = { args: { notice: 'reauth' } };
