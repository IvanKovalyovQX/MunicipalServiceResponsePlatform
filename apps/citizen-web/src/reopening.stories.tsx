import type { Me, OwnComplaint } from '@msrp/contracts';
import {
  earlierRounds,
  ready,
  resolvedPage,
  TYPED,
  UNBROKEN,
} from '@msrp/ui/complaints/story-data';
import { ApiError } from '@msrp/ui/http';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import { MyComplaintScreen } from './complaint-screens.tsx';
import { reopenDrafts } from './reopen-draft.ts';
import { Reopening, type ReopenPort } from './reopening.tsx';
import { expectInOrder, PHONE, resident, texts, withSession } from './story-kit.tsx';

let t: ReturnType<typeof texts>;
/** What the server has. */
let saved: OwnComplaint;
const reopen = fn<ReopenPort['reopen']>();
const reopened = (reason: string): OwnComplaint => ({
  ...{ ...resolvedPage, version: resolvedPage.version + 1, status: 'OPEN', evidence: [] },
  ...{ closedAt: undefined, closingComment: undefined, canReopen: false, reopenUntil: undefined },
  earlierEvidence: [{ ...earlierRounds[0]!, reopenReason: reason }],
});
/** Saves as the server does, also when the same request comes again. */
const save: ReopenPort['reopen'] = (id, { reason }) => {
  saved = reopened(reason);
  return Promise.resolve({ id, status: 'OPEN', version: saved.version });
};
const refuse = (status: number, code: ApiError['code']) => () =>
  Promise.reject(new ApiError(status, code));

/** The page of the author, with a button in place of signing out and in. */
function Page() {
  const [shown, setShown] = useState(saved);
  const [me, setMe] = useState<Me | null>(resident);
  const port: ReopenPort = {
    reopen,
    reread: () => {
      setShown(saved);
      return Promise.resolve(saved);
    },
  };
  return (
    <>
      <button
        type="button"
        tabIndex={-1}
        data-helper
        data-testid="session"
        onClick={() => setMe(me ? null : resident)}
      >
        {'1'}
      </button>
      {me && (
        <MyComplaintScreen
          value={ready(shown)}
          reopening={(complaint) => <Reopening {...{ complaint, port }} residentId={me.id} />}
        />
      )}
    </>
  );
}
const meta: Meta = {
  title: 'Citizen/Reopening',
  render: () => <Page />,
  decorators: [
    withSession({}),
    (Story) => (
      <MemoryRouter initialEntries={['/my-complaints/closed']}>
        <Story />
      </MemoryRouter>
    ),
  ],
  beforeEach: ({ globals }) => {
    t = texts(globals);
    saved = resolvedPage;
    reopenDrafts.clear();
    reopen.mockReset().mockImplementation(save);
  },
};
export default meta;
type Story = StoryObj;

const main = () => within(screen.getByRole('main'));
const button = (name: string) => main().getByRole('button', { name });
const reason = () => main().getByRole('textbox', { name: t('reopening.reason') });
const open = () => userEvent.click(button(t('reopening.open')));
const send = () => userEvent.click(button(t('report.send')));
const write = async () => {
  await open();
  await userEvent.type(reason(), TYPED);
};
const alert = () => main().findByRole('alert');
const TURNS = {
  ...PHONE,
  turns: [
    [640, 360],
    [1280, 800],
    [360, 640],
  ],
} as const;
/** stage1-look-complaints AC-02: the message is before what was reported, focused and in sight. */
async function expectSeen(message: HTMLElement) {
  await expect(message).toHaveFocus();
  const { top, bottom } = message.getBoundingClientRect();
  await expect(top).toBeGreaterThanOrEqual(0);
  await expect(bottom).toBeLessThanOrEqual(innerHeight);
  await expectInOrder(message, main().getByRole('heading', { name: t('report.description') }));
}
const BODY = { version: resolvedPage.version, reason: TYPED };

const expectDone = async () => {
  const result = await main().findByText(t('reopening.done'));
  await expectSeen(result);
  await expect(main().getByText(t('complaint.status.OPEN'))).toBeVisible();
  await expect(main().queryByRole('button', { name: t('reopening.open') })).toBeNull();
  await expect(main().queryByRole('textbox')).toBeNull();
  const section = main().getByRole('heading', { name: t('visibility.earlier') }).parentElement!;
  await expect(section).toHaveTextContent(TYPED);
};

/** stage1-moderation AC-49 LIF-09 DF-9 AC-NFR-03 */
export const Available: Story = {
  parameters: TURNS,
  play: async ({ globals }) => {
    // The end of the time in the city, not where the browser is.
    const date =
      globals.locale === 'en' ? '30 December 2026 at 12:00' : '30 грудня 2026 р. о 12:00';
    await expect(main().getByText(t('reopening.until', { date }))).toBeVisible();
    await open();
    await expect(reason()).toHaveFocus();
    await expect(reason()).toHaveAccessibleDescription(t('reopening.hint'));
    await userEvent.click(button(t('common.cancel')));
    await expect(button(t('reopening.open'))).toHaveFocus();
    await write();
    await send();
    await expect(reopen).toHaveBeenCalledWith(resolvedPage.id, BODY);
    await expectDone();
  },
};
/** stage1-look-object AC-08 N-5: a field that the lower edge cuts off is brought into sight whole. */
const fieldInLowWindow = (width: number): Story => ({
  parameters: { windowSize: { width, height: 480 }, focusAt: [[width, 480]] },
  play: async () => {
    await open();
    const box = () => reason().getBoundingClientRect();
    reason().blur();
    // Its first line is in sight, where the browser itself sees no need to move the page.
    scrollBy(0, box().top - (innerHeight - 60));
    await expect(box().bottom).toBeGreaterThan(innerHeight);
    await userEvent.keyboard('{Shift}');
    reason().focus({ preventScroll: true });
    await expect(box().top).toBeGreaterThanOrEqual(0);
    await expect(box().bottom).toBeLessThanOrEqual(innerHeight);
  },
});
export const FieldInLowWindow = fieldInLowWindow(1280);
export const FieldInLowWindowOnPhone = fieldInLowWindow(360);
/** AC-49 */
export const Mistakes: Story = {
  parameters: TURNS,
  play: async () => {
    await open();
    await userEvent.type(reason(), '  ');
    await send();
    await expect(reason()).toHaveFocus();
    await expect(reason()).toHaveAccessibleDescription(
      `${t('reopening.hint')} ${t('reopening.reasonMissing')}`,
    );
    await userEvent.clear(reason());
    await userEvent.paste('0'.repeat(1001));
    await send();
    await expect(reason()).toHaveAccessibleDescription(
      `${t('reopening.hint')} ${t('reopening.reasonLong')}`,
    );
    await expect(reopen).not.toHaveBeenCalled();
  },
};
/** AC-50 CMP-09 */
export const DoubleClick: Story = {
  play: async () => {
    const answer = Promise.withResolvers<undefined>();
    reopen.mockImplementation(async (id, body) => {
      await answer.promise;
      return save(id, body);
    });
    await write();
    await userEvent.dblClick(button(t('report.send')));
    await expect(within(main().getByRole('form')).getByRole('status')).toHaveTextContent(
      t('report.sending'),
    );
    await userEvent.click(button(t('report.sending')));
    answer.resolve(undefined);
    await expectDone();
    await expect(reopen).toHaveBeenCalledOnce();
  },
};
/** AC-50: it was saved, but the answer got lost. The repeat is the same request. */
export const WithoutAnswer: Story = {
  play: async () => {
    reopen.mockImplementationOnce(async (id, body) => {
      await save(id, body);
      throw new TypeError('Failed to fetch');
    });
    await write();
    await send();
    await expect(await alert()).toHaveTextContent(t('reopening.unconfirmed'));
    await expect(await alert()).toHaveFocus();
    await expect(reason()).toHaveValue(TYPED);
    await send();
    await expectDone();
    await expect(reopen.mock.calls).toEqual([
      [resolvedPage.id, BODY],
      [resolvedPage.id, BODY],
    ]);
  },
};
/** AC-50: another service is down, and the complaint itself says that nothing was saved. */
export const Unavailable: Story = {
  parameters: PHONE,
  play: async () => {
    reopen.mockImplementationOnce(refuse(502, 'UPSTREAM_UNAVAILABLE'));
    await write();
    await send();
    await expect(await alert()).toHaveTextContent(t('reopening.unavailable'));
    await expectSeen(await alert());
    await expect(reason()).toHaveValue(TYPED);
    await send();
    await expectDone();
  },
};
/** The same answer, but it was saved. */
export const UnavailableAndSaved: Story = {
  play: async () => {
    reopen.mockImplementationOnce(async (id, body) => {
      await save(id, body);
      throw new ApiError(502, 'UPSTREAM_UNAVAILABLE');
    });
    await write();
    await send();
    await expectDone();
    await expect(reopen).toHaveBeenCalledOnce();
  },
};
/** AC-50: the page was opened before the time ended. */
export const Expired: Story = {
  parameters: PHONE,
  play: async () => {
    reopen.mockImplementation(() => {
      saved = { ...resolvedPage, canReopen: false };
      return refuse(409, 'REOPEN_WINDOW_EXPIRED')();
    });
    await write();
    await send();
    await expect(await alert()).toHaveTextContent(t('reopening.expired'));
    await expectSeen(await alert());
    await expect(reason()).toHaveValue(TYPED);
    await userEvent.click(button(t('common.cancel')));
    await expect(main().queryByRole('button', { name: t('reopening.open') })).toBeNull();
    await expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
  },
};
/** stage1-look-complaints AC-02: opened in another tab. The status changes under the form. */
export const ReopenedElsewhere: Story = {
  parameters: TURNS,
  play: async () => {
    reopen.mockImplementationOnce(() => {
      saved = reopened('1 / 1');
      return refuse(409, 'INVALID_TRANSITION')();
    });
    await write();
    const form = main().getByRole('form');
    await send();
    await expect(await alert()).toHaveTextContent(t('queue.changed'));
    await expect(main().getByText(t('complaint.status.OPEN'))).toBeVisible();
    await expectSeen(await alert());
    await expect(main().getByRole('form')).toBe(form);
    await expect(reason()).toHaveValue(TYPED);
  },
};
/** Its button is gone, and the focus goes to the heading. */
export const CancelledAfterChange: Story = {
  play: async (context) => {
    await ReopenedElsewhere.play!(context);
    await userEvent.click(button(t('common.cancel')));
    await expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
  },
};
/** Opened in another tab, and closed again since. */
export const ChangedMeanwhile: Story = {
  play: async () => {
    reopen.mockImplementationOnce(() => {
      saved = { ...resolvedPage, version: 9 };
      return refuse(409, 'VERSION_CONFLICT')();
    });
    await write();
    await send();
    await expect(await alert()).toHaveTextContent(t('queue.changed'));
    await expect(reason()).toHaveValue(TYPED);
    await send();
    await expect(reopen.mock.lastCall?.[1]).toEqual({ ...BODY, version: 9 });
  },
};
/** AC-50 SI-6: the text is still there after signing in again. */
export const SessionEnded: Story = {
  play: async () => {
    await write();
    const session = screen.getByTestId('session');
    await userEvent.click(session);
    await waitFor(() => expect(screen.queryByRole('main')).toBeNull());
    await userEvent.click(session);
    await expect(reason()).toHaveValue(TYPED);
    await send();
    await expectDone();
  },
};
/** AC-49 DF-11 */
export const Ended: Story = {
  beforeEach: () => {
    saved = { ...resolvedPage, canReopen: false };
  },
  play: async ({ globals }) => {
    const date = globals.locale === 'en' ? '30 December 2026' : '30 грудня 2026 р.';
    await expect(main().getByText(t('reopening.ended', { date }))).toBeVisible();
    await expect(main().queryByRole('button', { name: t('reopening.open') })).toBeNull();
  },
};
/** AC-NFR-05: in the form, and afterwards on the page. */
export const LongReason: Story = {
  parameters: {
    ...{ header: true, forced: true },
    windows: [
      [320, 568],
      [360, 640],
      [320, 256],
      [1280, 800],
      [640, 400],
    ],
  },
  beforeEach: () => {
    const long = UNBROKEN.slice(0, 1000);
    saved = {
      ...resolvedPage,
      ...{ closingComment: long },
      earlierEvidence: [{ ...earlierRounds[0]!, closingComment: long, reopenReason: long }],
    };
  },
  play: async () => {
    await open();
    await userEvent.paste(UNBROKEN.slice(0, 1000));
    await expect(reason()).toHaveValue(UNBROKEN.slice(0, 1000));
    // With a mistake, so that its message is checked as well.
    await userEvent.paste('0');
    await send();
    await expect(reason()).toHaveAccessibleDescription(
      `${t('reopening.hint')} ${t('reopening.reasonLong')}`,
    );
  },
};
