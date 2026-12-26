import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { Route, Routes } from 'react-router';
import { expect, fn, spyOn, userEvent, waitFor, within } from 'storybook/test';
import { CategoriesRoute, SetupNeededRoute, SignInRoute, VerifyRoute } from './pages.tsx';
import { SessionWarningDialog } from './screens/session-warning-dialog.tsx';
import {
  NoAccessScreen,
  SetupNeededScreen,
  SignInScreen,
  VerifyScreen,
} from './screens/sign-in-screens.tsx';
import { api, queryClient } from './session.ts';
import { admin, cityA, failsWith, inPanel, person, road, roads, texts } from './story-kit.tsx';

const PORTAL = 'http://localhost:5174/';
const meta: Meta = { title: 'Admin/Sign-in', decorators: [inPanel] };
export default meta;
type Story = StoryObj;
type Texts = ReturnType<typeof texts>;

async function typePassword(root: HTMLElement, t: Texts) {
  const canvas = within(root);
  await userEvent.type(canvas.getByLabelText(t('field.email')), 'pl@example.test');
  await userEvent.type(canvas.getByLabelText(t('field.password')), 'Quiet-Meadow-2026');
  await userEvent.click(canvas.getByRole('button', { name: t('auth.signIn') }));
}

/** AC-01(d). */
export const Password: Story = {
  render: () => (
    <SignInScreen forgotUrl={`${PORTAL}forgot-password`} onSubmit={() => Promise.resolve()} />
  ),
  play: async ({ canvasElement, globals }) => {
    const link = within(canvasElement).getByRole('link', { name: texts(globals)('auth.forgot') });
    await expect(link).toHaveAttribute('href', `${PORTAL}forgot-password`);
  },
};
export const WrongPassword: Story = {
  render: () => <SignInScreen onSubmit={failsWith(401, 'INVALID_CREDENTIALS')} />,
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    await typePassword(canvasElement, t);
    await expect(await within(canvasElement).findByRole('alert')).toHaveTextContent(
      t('problem.credentials'),
    );
  },
};
export const TooManyAttempts: Story = {
  render: () => <SignInScreen onSubmit={failsWith(429, 'RATE_LIMITED', { retryAfter: 600 })} />,
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    await typePassword(canvasElement, t);
    await expect(await within(canvasElement).findByRole('alert')).toHaveTextContent(
      t('problem.rateLimitedFor', { minutes: 10 }),
    );
  },
};
export const SessionEnded: Story = {
  render: () => <SignInScreen notice="expired" onSubmit={() => Promise.resolve()} />,
  play: async ({ canvasElement, globals }) => {
    await expect(within(canvasElement).getByRole('status')).toHaveTextContent(
      texts(globals)('portal.signIn.expired'),
    );
  },
};
export const StepExpired: Story = {
  render: () => <SignInScreen notice="step-expired" onSubmit={() => Promise.resolve()} />,
};

const onVerify = fn(() => Promise.resolve());
export const SecondFactor: Story = {
  render: () => <VerifyScreen onSubmit={onVerify} />,
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const canvas = within(canvasElement);
    onVerify.mockClear();
    const submit = () =>
      userEvent.click(canvas.getByRole('button', { name: t('portal.verify.submit') }));
    await userEvent.type(canvas.getByLabelText(t('portal.setup.code')), '12');
    await submit();
    await expect(canvas.getByText(t('fieldError.code'))).toBeVisible();
    await expect(onVerify).not.toHaveBeenCalled();
    await userEvent.type(canvas.getByLabelText(t('portal.setup.code')), '3 456');
    await submit();
    await expect(onVerify).toHaveBeenLastCalledWith({ code: '123456' });
    await userEvent.click(canvas.getByRole('button', { name: t('portal.verify.useRecovery') }));
    await userEvent.type(canvas.getByLabelText(t('portal.verify.recoveryCode')), ' K7MQ-2X3P ');
    await submit();
    await expect(onVerify).toHaveBeenLastCalledWith({ recoveryCode: 'K7MQ-2X3P' });
  },
};
export const WrongCode: Story = {
  render: () => <VerifyScreen onSubmit={failsWith(401, 'INVALID_CREDENTIALS')} />,
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText(t('portal.setup.code')), '123456{Enter}');
    await expect(await canvas.findByRole('alert')).toHaveTextContent(t('portal.setup.wrongCode'));
  },
};
export const SetupNeeded: Story = {
  render: () => <SetupNeededScreen portalUrl={PORTAL} />,
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('heading', { level: 1 })).toHaveTextContent(
      t('admin.setupTitle'),
    );
    await expect(canvas.getByRole('link', { name: t('admin.toPortal') })).toHaveAttribute(
      ...(['href', PORTAL] as const),
    );
  },
};
const onSignOut = fn(() => Promise.resolve());
export const NoAccess: Story = {
  render: () => <NoAccessScreen person={{ ...person, onSignOut }} portalUrl={PORTAL} />,
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const canvas = within(canvasElement);
    onSignOut.mockClear();
    await expect(canvas.getByText(t('admin.noAccessText'))).toBeVisible();
    await expect(canvas.getByRole('link', { name: t('admin.toPortal') })).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: t('auth.signOut') }));
    await expect(onSignOut).toHaveBeenCalledOnce();
  },
};
export const SignOutFailed: Story = {
  render: () => (
    <NoAccessScreen
      person={{ ...person, onSignOut: failsWith(502, 'UPSTREAM_UNAVAILABLE') }}
      portalUrl={PORTAL}
    />
  ),
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const canvas = within(canvasElement);
    const button = canvas.getByRole('button', { name: t('auth.signOut') });
    await userEvent.click(button);
    await expect(await canvas.findByRole('alert')).toHaveTextContent(t('problem.temporary'));
    await expect(button).not.toHaveAttribute('aria-disabled');
  },
};

const onStay = fn(() => Promise.resolve());
export const IdleWarning: Story = {
  render: () => (
    <SessionWarningDialog kind="idle" minutes={5} onStay={onStay} onDismiss={() => undefined} />
  ),
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    onStay.mockClear();
    const dialog = within(canvasElement).getByRole('alertdialog');
    await expect(dialog).toHaveAccessibleName(t('portal.session.idleTitle'));
    await expect(dialog).toHaveAccessibleDescription(t('admin.idle', { minutes: 5 }));
    await expect(within(dialog).getByRole('heading')).toHaveFocus();
    await userEvent.click(within(dialog).getByRole('button', { name: t('portal.session.stay') }));
    await expect(onStay).toHaveBeenCalledOnce();
  },
};
export const FinalWarning: Story = {
  render: () => (
    <SessionWarningDialog
      kind="final"
      minutes={5}
      onStay={() => Promise.resolve()}
      onDismiss={() => undefined}
    />
  ),
};

/** The real pages and session, with answers of its own. */
const wholePanel: Partial<Story> = {
  parameters: { path: `/cities/${cityA.id}` },
  render: () => (
    <QueryClientProvider client={queryClient}>
      <Routes>
        <Route path="/cities/:cityId" element={<CategoriesRoute />} />
        <Route path="/sign-in" element={<SignInRoute />} />
        <Route path="/2fa" element={<VerifyRoute />} />
        <Route path="/setup-needed" element={<SetupNeededRoute />} />
      </Routes>
    </QueryClientProvider>
  ),
  beforeEach: () => {
    queryClient.clear();
    sessionStorage.clear();
    const getMe = spyOn(api, 'getMe').mockImplementation(failsWith(401, 'UNAUTHENTICATED'));
    const mocks = [
      getMe,
      spyOn(api, 'verifyTwoFactor').mockImplementation(() => {
        getMe.mockResolvedValue(admin);
        return Promise.resolve(admin);
      }),
      spyOn(api, 'listCities').mockResolvedValue([cityA]),
      spyOn(api, 'listCategories').mockResolvedValue([roads]),
      spyOn(api, 'listDepartments').mockResolvedValue([road]),
    ];
    return () => mocks.forEach((mock) => mock.mockRestore());
  },
};

/** AC-01(c, d): from the address that was asked for through both steps, until the session ends. */
export const WholeSignIn: Story = {
  ...wholePanel,
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const canvas = within(canvasElement);
    const signIn = spyOn(api, 'signIn').mockResolvedValue({ next: 'VERIFY' });
    const heading = (name: string) => canvas.findByRole('heading', { level: 1, name });
    await heading(t('auth.signInTitle'));
    await expect(canvas.queryByText(t('portal.signIn.expired'))).toBeNull();
    await typePassword(canvasElement, t);
    await userEvent.type(await canvas.findByLabelText(t('portal.setup.code')), '123456{Enter}');
    await heading(t('admin.title', { city: cityA.name[globals.locale === 'en' ? 'en' : 'uk'] }));

    // The session has ended meanwhile, and "Edit" is the first thing that asks the server.
    spyOn(api, 'listDepartments').mockImplementation(() => {
      queryClient.setQueryData(['staff', 'me'], null);
      return failsWith(401, 'UNAUTHENTICATED')();
    });
    const edit = new RegExp(`^${t('admin.edit')}: `);
    await userEvent.click(await canvas.findByRole('button', { name: edit }));
    await heading(t('auth.signInTitle'));
    await expect(canvas.getByRole('status')).toHaveTextContent(t('portal.signIn.expired'));
    signIn.mockRestore();
  },
};

/** AC-01(c, d) D-06: the panel makes no key for a person without a second factor. */
export const WholeSignInWithoutSecondFactor: Story = {
  ...wholePanel,
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const signIn = spyOn(api, 'signIn').mockResolvedValue({ next: 'SETUP' });
    const canvas = within(canvasElement);
    await canvas.findByRole('heading', { level: 1, name: t('auth.signInTitle') });
    await typePassword(canvasElement, t);
    await waitFor(() =>
      expect(canvas.getByRole('heading', { level: 1 })).toHaveTextContent(t('admin.setupTitle')),
    );
    signIn.mockRestore();
  },
};
