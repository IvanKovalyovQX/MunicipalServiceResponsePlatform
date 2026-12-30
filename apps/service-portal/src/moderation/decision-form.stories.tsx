import type { StaffComplaint, StaffMe } from '@msrp/contracts';
import { photo, TYPED, UNBROKEN } from '@msrp/ui/complaints/story-data';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import {
  day,
  fakeServer,
  lost,
  mine,
  moment,
  never,
  page,
  Pages,
  refuse,
  session,
  setLanguage,
  staffFile,
  text as t,
  waiting,
  type FakeServer,
} from '../complaints/story-kit.tsx';
import { portalAdmin } from '../story-kit.tsx';

let server: FakeServer;
const meta: Meta<typeof Pages> = {
  title: 'Portal/Moderation decision',
  component: Pages,
  parameters: { windows: [[1024, 768]] },
  beforeEach: ({ globals }) => void setLanguage(globals),
  args: { me: portalAdmin },
  render: (args) => <Pages {...args} server={server} />,
};
export default meta;
type Story = StoryObj<{ me: StaffMe }>;

const undecided: StaffComplaint = {
  ...{ ...waiting, canModerate: true },
  files: [staffFile('f1'), staffFile('f2', {}, photo('#a7b77a'))],
};
const CLOSED_AT = '2026-12-24T10:00:00Z';
const proof = staffFile('e1', {}, photo('#a7b77a'));
const resolved: StaffComplaint = {
  ...{ ...mine, files: undecided.files, canModerate: true, actions: [] },
  ...{ status: 'CLOSED', closedAt: CLOSED_AT, evidence: [proof] },
};
const blocked: StaffComplaint = {
  ...resolved,
  files: [staffFile('f1'), { id: 'f2', kind: 'PHOTO', status: 'PROCESSING', isHidden: false }],
};
const prepare = (card: StaffComplaint, change?: (port: FakeServer['port']) => void) => () => {
  server = fakeServer(card);
  change?.(server.port);
};

const form = async () => within(await page().findByRole('form', { name: t('moderation.title') }));
const photoName = (number: number, total = 2) => t('complaint.photo', { number, total });
const description = () => t('queue.label.description');
const evidenceName = () =>
  [
    t('queue.label.evidence'),
    t('complaint.resolvedOn', { date: day(CLOSED_AT) }),
    photoName(1, 1),
  ].join(' · ');
const group = async (name: string) => within((await form()).getByRole('group', { name }));
const radio = async (name: string, choice: 'SHOW' | 'HIDE') =>
  (await group(name)).getByRole('radio', { name: t(`moderation.${choice}`) });
const choose = async (name: string, choice: 'SHOW' | 'HIDE') =>
  userEvent.click(await radio(name, choice));
const press = async (name: string) => userEvent.click((await form()).getByRole('button', { name }));
const save = () => press(t('moderation.save'));
const reason = async () => (await form()).getByLabelText(t('moderation.comment'));
const errors = async () => (await form()).queryAllByText(t('moderation.choiceMissing'));

/** stage1-moderation AC-44 PRV-04 DF-2 */
export const NothingChosen: Story = {
  beforeEach: prepare(undecided),
  play: async () => {
    for (const it of (await form()).getAllByRole('radio')) await expect(it).not.toBeChecked();
    await expect((await form()).getAllByText(t('moderation.state.NOT_DECIDED'))).toHaveLength(3);
    // stage1-look-decisions AC-NFR-01: each group says its present state.
    const names = [description(), photoName(1), photoName(2)];
    for (const name of names)
      await expect((await form()).getByRole('group', { name })).toHaveAccessibleDescription(
        t('moderation.state.NOT_DECIDED'),
      );
    await save();
    await expect(await errors()).toHaveLength(3);
    await expect(await radio(description(), 'SHOW')).toHaveFocus();
    await choose(description(), 'SHOW');
    await save();
    await expect(await errors()).toHaveLength(2);
    const first = await radio(photoName(1), 'SHOW');
    await expect(first).toHaveFocus();
    await expect(first).toHaveAccessibleDescription(t('moderation.choiceMissing'));
    await expect(server.port.moderate).not.toHaveBeenCalled();
  },
};

/** stage1-look-frame AC-08: the menu of a phone opens and closes over a comment that is not saved. */
export const BesideTheMenu: Story = {
  parameters: { windowSize: { width: 360, height: 640 } },
  beforeEach: prepare(resolved),
  play: async () => {
    await choose(evidenceName(), 'HIDE');
    const field = await reason();
    await userEvent.type(field, 'x y');
    const toggle = screen.getByRole('button', { name: t('portal.menuButton') });
    await userEvent.click(toggle);
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(toggle);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(await reason()).toBe(field);
    await expect(field).toHaveValue('x y');
    await expect(await radio(evidenceName(), 'HIDE')).toBeChecked();
  },
};

/** AC-44: everything at once, one of them changed, and saved. */
export const ShowEverything: Story = {
  beforeEach: prepare(undecided, (port) =>
    port.moderate.mockImplementation((id) => {
      server.state.card = {
        ...{ ...undecided, moderationStatus: 'APPROVED', moderationVersion: 1 },
        files: [{ ...undecided.files[0]!, isHidden: true }, undecided.files[1]!],
        log: [
          ...undecided.log,
          {
            ...{ at: '2026-12-25T10:00:00Z', action: 'moderate', actor: 'STAFF', toStatus: 'OPEN' },
            name: portalAdmin.name,
            changes: [
              { target: 'TEXT', from: 'NOT_DECIDED', to: 'SHOWN' },
              { target: 'FILE', fileId: 'f1', from: 'NOT_DECIDED', to: 'HIDDEN' },
              { target: 'FILE', fileId: 'f2', from: 'NOT_DECIDED', to: 'SHOWN' },
            ],
          },
        ],
      };
      return Promise.resolve({ id, moderationVersion: 1 });
    }),
  ),
  play: async () => {
    await press(t('moderation.showAll'));
    for (const name of [description(), photoName(1), photoName(2)]) {
      await expect(await radio(name, 'SHOW')).toBeChecked();
    }
    await expect(server.port.moderate).not.toHaveBeenCalled();
    await choose(photoName(1), 'HIDE');
    await expect((await form()).getByText(t('moderation.oldLinks'))).toBeVisible();
    await expect((await form()).queryByRole('textbox')).toBeNull();
    await save();
    const result = await page().findByText(t('moderation.saved'));
    await expect(result).toHaveFocus();
    await expect(server.port.moderate).toHaveBeenCalledOnce();
    await expect(server.port.moderate).toHaveBeenCalledWith(undecided.id, {
      ...{ moderationVersion: 0, text: 'SHOW' },
      files: [
        { id: 'f1', hidden: true },
        { id: 'f2', hidden: false },
      ],
    });
    const files = page().getAllByRole('list', { name: t('queue.label.files') })[0]!;
    const [hidden, shown] = within(files).getAllByRole('listitem');
    await expect(hidden).toHaveTextContent(t('moderation.state.HIDDEN'));
    await expect(shown).not.toHaveTextContent(t('moderation.state.HIDDEN'));
    const history = within(page().getByRole('list', { name: t('queue.label.history') }));
    const [, entry] = history.getAllByRole('listitem');
    await expect(entry).toHaveTextContent(t('moderation.decision'));
    await expect(entry).toHaveTextContent(
      t('moderation.change', {
        name: photoName(1),
        from: t('moderation.state.NOT_DECIDED'),
        to: t('moderation.state.HIDDEN'),
      }),
    );
    // Nothing is left that could get lost.
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    await expect(event.defaultPrevented).toBe(false);
  },
};

/** AC-45 DF-3 D-13 R-4 DF-7: only evidence can be decided, and hiding it needs a comment. */
export const HidingEvidence: Story = {
  beforeEach: prepare(blocked, (port) =>
    port.moderate.mockImplementation((id) => {
      server.state.card = {
        ...{ ...blocked, moderationVersion: 1, evidence: [{ ...proof, isHidden: true }] },
      };
      return Promise.resolve({ id, moderationVersion: 1 });
    }),
  ),
  play: async () => {
    await expect((await form()).getByText(t('moderation.processing'))).toBeVisible();
    for (const name of [description(), photoName(1)]) {
      await expect(await radio(name, 'SHOW')).toBeDisabled();
    }
    const button = (await form()).getByRole('button', { name: t('moderation.save') });
    await expect(button).toHaveAttribute('aria-disabled', 'true');
    await expect(button).toHaveAccessibleDescription(t('moderation.processing'));
    await expect(await radio(evidenceName(), 'SHOW')).toBeChecked();
    await choose(evidenceName(), 'HIDE');
    await expect((await form()).getByText(t('moderation.oldLinks'))).toBeVisible();
    await save();
    await expect(await reason()).toHaveFocus();
    await expect(await reason()).toHaveAccessibleDescription(
      `${t('queue.form.staffHint')} ${t('moderation.commentMissing')}`,
    );
    await expect(server.port.moderate).not.toHaveBeenCalled();
    await userEvent.type(await reason(), ` ${TYPED} `);
    await save();
    await expect(await page().findByText(t('moderation.saved'))).toBeVisible();
    await expect(server.port.moderate.mock.lastCall?.[1]).toEqual({
      ...{ moderationVersion: 0, comment: TYPED },
      files: [{ id: 'e1', hidden: true }],
    });
    const shown = page().getAllByRole('list', { name: t('queue.label.evidence') })[0]!;
    await expect(shown).toHaveTextContent(t('moderation.state.HIDDEN'));
  },
};
/** stage1-look-object AC-08 N-5: with the Tab key the field is in sight whole, also in a low window. */
export const FieldInLowWindow: Story = {
  parameters: {
    focusAt: [
      [1280, 480],
      [360, 480],
    ],
  },
  beforeEach: prepare(resolved),
  play: async () => {
    await choose(evidenceName(), 'HIDE');
    await expect(await reason()).toBeVisible();
  },
};
export const Processing: Story = {
  beforeEach: prepare(blocked),
  play: async () => {
    await expect((await form()).getByText(t('moderation.processing'))).toBeVisible();
  },
};

/** AC-46 DF-4 MT-2: what the person had chosen stays beside the present state. */
export const SomebodyWasFaster: Story = {
  beforeEach: prepare(undecided, (port) =>
    port.moderate.mockImplementationOnce(() => {
      server.state.card = {
        ...{ ...undecided, moderationStatus: 'TEXT_HIDDEN', moderationVersion: 1 },
      };
      return refuse(409, 'VERSION_CONFLICT');
    }),
  ),
  play: async () => {
    await press(t('moderation.showAll'));
    await save();
    const alert = await page().findByRole('alert');
    await expect(alert).toHaveTextContent(t('moderation.changed'));
    await expect(alert).toHaveFocus();
    await waitFor(async () =>
      expect((await form()).getAllByText(t('moderation.state.SHOWN'))).toHaveLength(2),
    );
    const text = await group(description());
    await expect(text.getByText(t('moderation.state.HIDDEN'))).toBeVisible();
    await expect(await radio(description(), 'SHOW')).toBeChecked();
    await save();
    await expect(await page().findByText(t('moderation.saved'))).toBeVisible();
    await expect(server.port.moderate.mock.lastCall?.[1]).toEqual({
      ...{ moderationVersion: 1, text: 'SHOW' },
    });
  },
};

/** AC-46 MT-1: sent again exactly as it was, although the first one had been saved. */
export const WithoutAnswer: Story = {
  beforeEach: prepare(undecided, (port) => port.moderate.mockImplementationOnce(lost)),
  play: async () => {
    await press(t('moderation.showAll'));
    await save();
    const alert = await page().findByRole('alert');
    await expect(alert).toHaveTextContent(t('queue.unconfirmed'));
    await expect(server.port.moderate).toHaveBeenCalledOnce();
    // It had been saved after all.
    server.state.card = { ...undecided, moderationStatus: 'APPROVED', moderationVersion: 1 };
    await userEvent.click(page().getByRole('button', { name: t('queue.refresh') }));
    await waitFor(async () =>
      expect((await form()).getAllByText(t('moderation.state.SHOWN'))).toHaveLength(3),
    );
    await save();
    await expect(await page().findByText(t('moderation.saved'))).toHaveFocus();
    const [first, second] = server.port.moderate.mock.calls;
    await expect(second).toEqual(first);
    await expect(second?.[1].moderationVersion).toBe(0);
  },
};

/** AC-46 W-03 */
export const WithoutLinks: Story = {
  beforeEach: prepare({
    ...{ ...undecided, filesUnavailable: true },
    files: undecided.files.map(({ id, kind, status, isHidden }) => ({
      ...{ id, kind, status, isHidden },
    })),
  }),
  play: async () => {
    const heading = await page().findByRole('heading', { name: t('moderation.title') });
    const section = within(heading.parentElement!);
    await expect(section.getByText(t('complaint.filesUnavailable'))).toBeVisible();
    await expect(page().queryByRole('form', { name: t('moderation.title') })).toBeNull();
  },
};

/** AC-46 W-08: the same person signs in again, and then somebody else. */
export const AfterSigningInAgain: Story = {
  beforeEach: prepare(resolved),
  play: async () => {
    await choose(photoName(2), 'HIDE');
    await choose(evidenceName(), 'HIDE');
    await userEvent.type(await reason(), TYPED);
    session.signIn(null);
    await waitFor(() => expect(screen.queryByRole('main')).toBeNull());
    session.signIn(portalAdmin);
    await screen.findByRole('main');
    await expect(await radio(photoName(2), 'HIDE')).toBeChecked();
    await expect(await radio(evidenceName(), 'HIDE')).toBeChecked();
    await expect(await reason()).toHaveValue(TYPED);
    session.signIn(null);
    await waitFor(() => expect(screen.queryByRole('main')).toBeNull());
    session.signIn({ ...portalAdmin, id: 'pa-2', name: 'Petro Koval' });
    await screen.findByRole('main');
    await expect(await radio(photoName(2), 'HIDE')).not.toBeChecked();
    await expect(await radio(evidenceName(), 'SHOW')).toBeChecked();
    await expect((await form()).queryByRole('textbox')).toBeNull();
  },
};

/** W-08: the complaint is gone, but the text is still the person's own. */
export const NoLongerAvailable: Story = {
  beforeEach: prepare(resolved),
  play: async () => {
    await choose(evidenceName(), 'HIDE');
    await userEvent.type(await reason(), TYPED);
    server.state.card = null;
    server.port.moderate.mockImplementationOnce(() => refuse(404, 'NOT_FOUND'));
    await save();
    await expect(await page().findByText(t('queue.card.notFound'))).toBeVisible();
    await expect(page().getByText(TYPED)).toBeVisible();
    await userEvent.click(page().getByRole('button', { name: t('common.close') }));
    await expect(page().queryByText(TYPED)).toBeNull();
    await expect(page().getByRole('heading', { level: 1 })).toHaveFocus();
  },
};
export const Sending: Story = {
  beforeEach: prepare(undecided, (port) => port.moderate.mockImplementation(never)),
  play: async () => {
    await press(t('moderation.showAll'));
    await userEvent.dblClick((await form()).getByRole('button', { name: t('moderation.save') }));
    await expect((await form()).getByRole('status')).toHaveTextContent(t('queue.sending'));
    await press(t('queue.sending'));
    await expect(server.port.moderate).toHaveBeenCalledOnce();
  },
};
/** AC-NFR-05: a thousand characters without a place to break the line. */
export const LongComment: Story = {
  beforeEach: prepare(resolved),
  play: async () => {
    await choose(evidenceName(), 'HIDE');
    await userEvent.click(await reason());
    await userEvent.paste(UNBROKEN.slice(0, 1001));
    await save();
    await expect((await form()).getByText(t('queue.error.commentLong'))).toBeVisible();
    await expect(server.port.moderate).not.toHaveBeenCalled();
  },
};

const isWarned = () => {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};
const rejected: StaffComplaint = {
  ...{ ...resolved, status: 'REJECTED', closedAt: undefined, canModerate: false },
};
const REASON = '777 / 7';
/** AC-46 AC-NFR-04: rejected by a colleague while the portal admin was deciding. */
export const RejectedMeanwhile: Story = {
  beforeEach: prepare(resolved, (port) =>
    port.moderate.mockImplementationOnce(() => {
      server.state.card = rejected;
      return refuse(409, 'INVALID_TRANSITION');
    }),
  ),
  play: async () => {
    await choose(evidenceName(), 'HIDE');
    await userEvent.type(await reason(), REASON);
    await save();
    await waitFor(() =>
      expect(page().queryByRole('form', { name: t('moderation.title') })).toBeNull(),
    );
    const alert = page().getByRole('alert');
    await expect(alert).toHaveTextContent(t('queue.changed'));
    await expect(alert).toHaveFocus();
    await expect(page().getByText(REASON)).toBeVisible();
    await expect(isWarned()).toBe(true);
    await userEvent.click(page().getByRole('button', { name: t('common.close') }));
    await expect(page().queryByText(REASON)).toBeNull();
    await expect(page().queryByRole('alert')).toBeNull();
    await expect(page().getByRole('heading', { level: 1 })).toHaveFocus();
    await expect(isWarned()).toBe(false);
  },
};
/** The same, noticed before anything was sent, and without a text. */
export const RejectedBeforeSending: Story = {
  beforeEach: prepare(undecided),
  play: async () => {
    await press(t('moderation.showAll'));
    server.state.card = { ...undecided, status: 'REJECTED', canModerate: false };
    await userEvent.click(page().getByRole('button', { name: t('queue.refresh') }));
    await expect(await page().findByRole('alert')).toHaveTextContent(t('queue.changed'));
    await expect(isWarned()).toBe(true);
    await userEvent.click(page().getByRole('button', { name: t('common.close') }));
    await expect(isWarned()).toBe(false);
  },
};
/** AC-NFR-04: every control has a name of its own, also with two closings on one day. */
export const ClosedTwiceInADay: Story = {
  beforeEach: prepare({
    ...resolved,
    earlierEvidence: [{ closedAt: '2026-12-24T08:00:00Z', files: [staffFile('e0')] }],
  }),
  play: async () => {
    const names = (await form())
      .getAllByRole('group')
      .map((it) => it.querySelector('legend')?.textContent);
    await expect(names).toHaveLength(5);
    await expect(new Set(names).size).toBe(5);
    // The section of the earlier evidence names it in the same way.
    const title = t('complaint.resolvedOn', { date: moment('2026-12-24T08:00:00Z') });
    await expect(page().getByRole('heading', { name: title })).toBeVisible();
  },
};

/** AC-46 MT-1: no answer, and then rejected by a colleague. Nobody calls it unsent. */
export const RejectedAfterLostAnswer: Story = {
  beforeEach: prepare(resolved, (port) => port.moderate.mockImplementationOnce(lost)),
  play: async () => {
    await choose(evidenceName(), 'HIDE');
    await userEvent.type(await reason(), REASON);
    await save();
    await expect(await page().findByRole('alert')).toHaveTextContent(t('queue.unconfirmed'));
    server.state.card = rejected;
    await userEvent.click(page().getByRole('button', { name: t('queue.refresh') }));
    await waitFor(() =>
      expect(page().queryByRole('form', { name: t('moderation.title') })).toBeNull(),
    );
    await expect(page().getByRole('alert')).toHaveTextContent(t('queue.unconfirmed'));
    await expect(page().queryByText(t('queue.unsent'))).toBeNull();
    await expect(page().getByText(REASON)).toBeVisible();
    await expect(isWarned()).toBe(true);
    await userEvent.click(page().getByRole('button', { name: t('moderation.save') }));
    await expect(await page().findByText(t('moderation.saved'))).toHaveFocus();
    const [first, second] = server.port.moderate.mock.calls;
    await expect(second).toEqual(first);
    await expect(page().queryByText(REASON)).toBeNull();
    await expect(isWarned()).toBe(false);
  },
};

/** AC-NFR-03 AC-NFR-04 MT-1: no answer, then the card is gone. The outcome is still found out. */
export const GoneAfterLostAnswer: Story = {
  beforeEach: prepare(resolved, (port) =>
    port.moderate
      .mockImplementationOnce(lost)
      .mockImplementationOnce(() => refuse(404, 'NOT_FOUND')),
  ),
  play: async () => {
    await choose(evidenceName(), 'HIDE');
    await userEvent.type(await reason(), REASON);
    await save();
    await page().findByText(t('queue.unconfirmed'));
    server.state.card = null;
    await userEvent.click(page().getByRole('button', { name: t('queue.refresh') }));
    await page().findByText(t('queue.card.notFound'));
    const again = () => userEvent.click(page().getByRole('button', { name: t('moderation.save') }));
    await again();
    // This answer says nothing about the first attempt.
    await waitFor(() => expect(server.port.moderate).toHaveBeenCalledTimes(2));
    await expect(await page().findByText(t('queue.unconfirmed'))).toBeVisible();
    await expect(page().getByText(REASON)).toBeVisible();
    await again();
    const done = await page().findByText(t('moderation.saved'));
    await expect(done).toHaveFocus();
    const [first, , third] = server.port.moderate.mock.calls;
    await expect(third).toEqual(first);
    await expect(page().queryByText(REASON)).toBeNull();
  },
};
