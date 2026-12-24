import type { Meta, StoryObj } from '@storybook/react-vite';
import { ApiError } from '@msrp/ui/http';
import { QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { Route, Routes } from 'react-router';
import { expect, fn, spyOn, userEvent, waitFor, within } from 'storybook/test';
import { SessionWarning } from '../session-warning.tsx';
import { api, forgetSession, queryClient, sessionClock } from '../session.ts';
import { SignInPage } from '../sign-in-pages.tsx';
import { HomePage } from '../staff-pages.tsx';
import { cities, failsWith, inRouter, petro, portalAdmin, texts, units } from '../story-kit.tsx';
import { WorkProvider, type RequestDraft } from '../work.tsx';
import { newDraft, RequestsScreen } from './requests-screen.tsx';
import { SessionWarningDialog } from './session-warning-dialog.tsx';

const done = () => Promise.resolve();
const onStay = fn(done);
const onDismiss = fn();

const meta: Meta<typeof SessionWarningDialog> = {
  title: 'Portal/Session warning',
  component: SessionWarningDialog,
  decorators: [inRouter],
  args: { kind: 'idle', minutes: 5, hasWork: false, onStay, onDismiss },
};
export default meta;
type Story = StoryObj<typeof SessionWarningDialog>;

/** AC-88: read out with its text, has the focus, works with the keyboard. */
export const Idle: Story = {
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    onStay.mockClear();
    const dialog = within(canvasElement).getByRole('alertdialog');
    await expect(dialog).toHaveAccessibleName(t('portal.session.idleTitle'));
    await expect(dialog).toHaveAccessibleDescription(t('portal.session.idle', { minutes: 5 }));
    await expect(within(dialog).getByRole('heading')).toHaveFocus();
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    await expect(onStay).toHaveBeenCalledOnce();
  },
};
export const IdleWithUnfinishedWork: Story = { args: { hasWork: true, minutes: 1 } };
export const Extending: Story = {
  args: { onStay: () => new Promise(() => undefined) },
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole('button');
    await userEvent.click(button);
    await expect(button).toHaveAttribute('aria-disabled', 'true');
  },
};
export const NotExtended: Story = {
  args: { onStay: failsWith(503, 'SERVICE_UNAVAILABLE') },
  play: async ({ canvasElement, globals }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button'));
    await expect(await canvas.findByRole('alert')).toHaveTextContent(
      texts(globals)('problem.temporary'),
    );
  },
};
/** AC-89: the 12-hour limit is not extended, and nothing offers it. */
export const Final: Story = {
  args: { kind: 'final', hasWork: true },
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    onDismiss.mockClear();
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('alertdialog')).toHaveAccessibleDescription(
      `${t('portal.session.final', { minutes: 5 })} ${t('portal.signIn.workKept')}`,
    );
    await expect(
      canvas.queryByRole('button', { name: t('portal.session.stay') }),
    ).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole('button', { name: t('portal.session.understood') }));
    await expect(onDismiss).toHaveBeenCalledOnce();
  },
};

function RequestsWithWarning() {
  const [draft, setDraft] = useState<RequestDraft>({
    ...newDraft(petro),
    open: true,
    rejecting: true,
    reason: 'Unknown person',
  });
  return (
    <WorkProvider>
      <RequestsScreen
        me={portalAdmin}
        onLanguage={() => undefined}
        requests={{ status: 'ready', data: [petro] }}
        cities={cities}
        units={units}
        drafts={{ [petro.id]: draft }}
        onDraft={(_id, next) => setDraft(next)}
        onApprove={done}
        onReject={done}
      />
      <SessionWarning staffId={portalAdmin.id} />
    </WorkProvider>
  );
}

/** AC-88: twice in a row, and nothing on the page changes. */
export const StayedSignedIn: Story = {
  render: () => <RequestsWithWarning />,
  beforeEach: () => () => sessionClock.stop(),
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const getMe = spyOn(api, 'getMe').mockResolvedValue(portalAdmin);
    const canvas = within(canvasElement);
    const reason = canvas.getByDisplayValue('Unknown person');
    reason.focus();
    // Four minutes are left, so the warning is due at once.
    const almostOver = { idleSeconds: 240, endsInSeconds: 40_000, warningSeconds: 300 };
    for (const time of [1, 2]) {
      sessionClock.start(almostOver, Date.now());
      const dialog = await canvas.findByRole('alertdialog');
      await expect(dialog).toHaveAccessibleDescription(t('portal.session.idle', { minutes: 4 }));
      await userEvent.click(within(dialog).getByRole('button'));
      await waitFor(() => expect(canvas.queryByRole('alertdialog')).not.toBeInTheDocument());
      await expect(getMe).toHaveBeenCalledTimes(time);
      await expect(reason).toHaveFocus();
      await expect(reason).toHaveValue('Unknown person');
    }
  },
};

let profileRequests = 0;

/** AC-88: the warning comes by itself, and without a choice the page closes with an explanation. */
export const EndsWithoutAChoice: Story = {
  render: () => (
    <QueryClientProvider client={queryClient}>
      <WorkProvider>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/sign-in" element={<SignInPage />} />
        </Routes>
      </WorkProvider>
    </QueryClientProvider>
  ),
  beforeEach: () => {
    profileRequests = 0;
    const getMe = spyOn(api, 'getMe').mockImplementation(() => {
      profileRequests += 1;
      if (profileRequests > 1) return Promise.reject(new ApiError(401, 'UNAUTHENTICATED'));
      const session = { idleSeconds: 4, endsInSeconds: 40_000, warningSeconds: 2 };
      return Promise.resolve({ ...portalAdmin, session });
    });
    return () => {
      getMe.mockRestore();
      forgetSession();
    };
  },
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const canvas = within(canvasElement);
    await canvas.findByRole('heading', { level: 1, name: t('portal.home.title') });
    await expect(canvas.queryByRole('alertdialog')).not.toBeInTheDocument();
    await canvas.findByRole('alertdialog', undefined, { timeout: 4000 });
    // Nothing has been asked since the page opened.
    await expect(profileRequests).toBe(1);
    await canvas.findByRole(
      'heading',
      { level: 1, name: t('auth.signInTitle') },
      { timeout: 5000 },
    );
    await expect(canvas.getByRole('main')).toHaveTextContent(t('portal.signIn.expired'));
  },
};
