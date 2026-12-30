import type { StaffComplaint, StaffMe } from '@msrp/contracts';
import { photo, TYPED, UNBROKEN } from '@msrp/ui/complaints/story-data';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, screen, userEvent, waitFor, within } from 'storybook/test';
import { controller, executor, platformAdmin, portalAdmin } from '../story-kit.tsx';
import {
  actions,
  COMPUTER,
  expectButtons,
  expectColumn,
  expectInOrder,
  fact,
  heading,
  history,
  long,
  longResolved,
  map,
  partOf,
  PHONE,
  SIZES,
  state,
  type Size,
} from './card-story-kit.tsx';
import type { FormAction } from './action-form.ts';
import {
  button,
  comment,
  day,
  fakeServer,
  form,
  ID,
  labelOf,
  mine,
  moment,
  openForm,
  page,
  Pages,
  press,
  refuse,
  sendForm,
  setLanguage,
  staffFile,
  text as t,
  waiting,
  type FakeServer,
} from './story-kit.tsx';

/** stage1-look-staff-complaint: the order, the column and the sizes of the page of a complaint. */
let server: FakeServer;
const meta: Meta<typeof Pages> = {
  title: 'Portal/Complaint layout',
  component: Pages,
  parameters: { header: true, forced: true },
  beforeEach: ({ globals }) => void setLanguage(globals),
  render: (args) => <Pages {...args} server={server} />,
};
export default meta;
type Story = StoryObj<{ me: StaffMe; path?: string }>;
const prepare = (card: StaffComplaint, change?: (port: FakeServer['port']) => void) => () => {
  server = fakeServer(card);
  change?.(server.port);
};
const shown = () => page().findByRole('img', { name: t('district.map') });
const reported = () => partOf(t('queue.label.description'));
const evidence = () => partOf(t('queue.label.evidence'));
const earlier = () => partOf(t('visibility.earlier'));
const decision = () => document.querySelector('main [data-moderation]')!;
const noHeading = (name: string) => expect(page().queryByRole('heading', { name })).toBeNull();
const top = () => [
  page().getByRole('heading', { level: 1, name: t('complaint.pageNumber', { number: 1024 }) }),
  page().getByRole('link', { name: t('queue.card.back') }),
  state(),
];

const inOrder = (
  size: Size,
  me: StaffMe,
  card: StaffComplaint,
  parts: () => readonly Element[],
  check: () => Promise<void> = () => Promise.resolve(),
): Story => ({
  parameters: size,
  args: { me },
  beforeEach: prepare(card),
  play: async () => {
    await shown();
    await expectInOrder(...top(), ...parts(), map(), history());
    const [first, ...others] = page().getAllByRole('heading');
    await expect(first!.tagName).toBe('H1');
    // Only a closing of earlier, and a group of files in the decision (stage1-look-decisions D-08),
    // stand under a heading of their own.
    const rounds = page().queryByRole('heading', { name: t('visibility.earlier') });
    for (const other of others) {
      const isRound = other !== rounds && rounds?.closest('section')?.contains(other);
      const isGroup =
        other.closest('[data-moderation]') !== null &&
        [t('queue.label.files'), t('queue.label.evidence')].includes(other.textContent);
      await expect(other.tagName, other.textContent).toBe(isRound || isGroup ? 'H3' : 'H2');
    }
    await expectColumn();
    await expectButtons();
    await check();
  },
});

const two = [staffFile('photo-1'), staffFile('photo-2', {}, photo('#a7b77a'))];
const fresh: StaffComplaint = { ...waiting, files: two };
const own: StaffComplaint = { ...mine, files: two };
const undecided: StaffComplaint = {
  ...{ ...fresh, canModerate: true, actions: ['transfer', 'reject'] },
};
const take = () => page().getByRole('button', { name: labelOf('take') });
const onWaiting = [executor, fresh, () => [reported(), take(), ...actions()]] as const;
const onTaken = [executor, own, () => [reported(), ...actions()]] as const;
const onUndecided = [portalAdmin, undecided, () => [reported(), ...actions(), decision()]] as const;
/** AC-01 D-03 */
export const WaitingOnPhone = inOrder(PHONE, ...onWaiting);
export const WaitingOnComputer = inOrder(COMPUTER, ...onWaiting);
export const TakenOnPhone = inOrder(PHONE, ...onTaken);
export const TakenOnComputer = inOrder(COMPUTER, ...onTaken);
export const UndecidedOnPhone = inOrder(PHONE, ...onUndecided);
export const UndecidedOnComputer = inOrder(COMPUTER, ...onUndecided);

const CLOSED_AT = '2026-12-24T10:00:00Z';
const resolved: StaffComplaint = {
  ...{ ...own, status: 'CLOSED', closedAt: CLOSED_AT, actions: [], closingComment: '333 / 3' },
  evidence: [staffFile('proof', {}, photo('#a7b77a')), staffFile('proof-2')],
};
const expectResult = async () => {
  const { borderTopWidth, borderTopColor } = getComputedStyle(evidence());
  await expect([borderTopWidth, borderTopColor]).toEqual(['2px', 'rgb(27, 98, 56)']);
  await expect(evidence()).toHaveTextContent('333 / 3');
  await expect(within(evidence()).getAllByRole('listitem')).toHaveLength(2);
};
const onResolved = [resolved, () => [reported(), evidence()], expectResult] as const;
/** AC-02 */
export const ResolvedOnPhone = inOrder(PHONE, controller, ...onResolved);
export const ResolvedOnComputer = inOrder(COMPUTER, executor, ...onResolved);

const rejected: StaffComplaint = {
  ...{ ...own, status: 'REJECTED', actions: [] },
  rejection: { reason: { code: 'SPAM', name: { uk: 'Спам', en: 'Spam' } }, comment: '444 / 4' },
};
const why = () =>
  page()
    .getByText(/Спам|Spam/)
    .closest('section')!;
const onRejected = [
  rejected,
  () => [why(), reported()],
  () => expect(why()).toHaveTextContent('444 / 4'),
] as const;
export const RejectedOnPhone = inOrder(PHONE, executor, ...onRejected);
export const RejectedOnComputer = inOrder(COMPUTER, controller, ...onRejected);

const round = { closedAt: CLOSED_AT, closingComment: '333 / 3' };
const reopened: StaffComplaint = {
  ...{ ...own, reopened: true, earlierEvidence: [{ ...round, files: [staffFile('old')] }] },
};
const onReopened = [
  reopened,
  () => [reported(), ...actions(), earlier()],
  async () => {
    await expect(state()).toHaveTextContent(t('reopening.mark'));
    await noHeading(t('queue.label.evidence'));
    for (const part of document.querySelectorAll('main section'))
      await expect(getComputedStyle(part).borderTopWidth).not.toBe('2px');
  },
] as const;
export const ReopenedOnPhone = inOrder(PHONE, executor, ...onReopened);
export const ReopenedOnComputer = inOrder(COMPUTER, executor, ...onReopened);

const at = '2026-12-22T08:00:00Z';
const busy: StaffComplaint = {
  ...{ ...waiting, isPriority: true, dueAt: '2026-12-21T10:00:00Z', subscriberCount: 2 },
  ...{ moderationStatus: 'TEXT_HIDDEN', actions: [] },
  files: [staffFile('f1', { isHidden: true }), staffFile('f2')],
  earlierEvidence: [{ ...round, files: [staffFile('old', { isHidden: true })] }],
  log: [
    ...mine.log,
    { at, action: 'release', actor: 'STAFF', fromStatus: 'IN_PROGRESS', toStatus: 'OPEN' },
    { at, action: 'transfer', actor: 'STAFF', fromStatus: 'OPEN', toStatus: 'OPEN' },
    {
      ...{ at, action: 'moderate', actor: 'STAFF', toStatus: 'OPEN' },
      changes: [{ target: 'TEXT', from: 'SHOWN', to: 'HIDDEN' }],
    },
  ],
};
const factsFor = (me: StaffMe, over: Partial<StaffComplaint> = {}): Story => ({
  args: { me, path: '/complaints?priority=true' },
  beforeEach: prepare({ ...busy, ...over }),
  play: async () => {
    // From the list and back, with its filters.
    await userEvent.click(await page().findByRole('link', { name: /1024/ }));
    await shown();
    const hidden = t('moderation.state.HIDDEN');
    for (const text of [
      t('complaint.status.OPEN'),
      t('queue.label.priority'),
      t('complaint.submittedOn', { date: day(waiting.createdAt) }),
      t('queue.label.deadline', { date: moment(busy.dueAt) }),
    ])
      await expect(state()).toHaveTextContent(text);
    await expect(state().querySelector('svg')).toBeVisible();
    for (const [label, value] of [
      ['queue.filter.category', /доріг|Road surfacing/],
      ['queue.label.object', /Центральна, 6|Tsentralna/],
      ['queue.filter.district', /Західний|West/],
      ['queue.label.unit', /Дорожня служба|Road service/],
      ['queue.label.assignee', t('queue.assigned.NONE')],
      ['queue.label.moderation', t('queue.moderation.TEXT_HIDDEN')],
      ['queue.label.subscribers', '2'],
    ] as const)
      await expect(fact(t(label))).toHaveTextContent(value);
    // Each mark at its own text or file.
    await expect(within(reported()).getByText(TYPED).nextElementSibling).toHaveTextContent(hidden);
    const files = within(reported()).getAllByRole('listitem');
    await expect(files[0]).toHaveTextContent(hidden);
    await expect(files[1]).not.toHaveTextContent(hidden);
    await expect(within(earlier()).getAllByText(hidden)).toHaveLength(1);
    await expect(map()).toHaveAttribute('data-object', 'house');
    const log = within(history()).getAllByRole('listitem');
    for (const [index, key] of (['submit', 'take', 'release', 'transfer'] as const).entries())
      await expect(log[index]).toHaveTextContent(t(`queue.log.${key}`));
    await expect(log[4]).toHaveTextContent(t('moderation.decision'));
    // By how much it is late is said in the lists only.
    await expect(page().queryByText(/Прострочено|Overdue/)).toBeNull();
    const names = page()
      .getAllByRole('button')
      .map(({ textContent }) => textContent);
    const isAdmin = me === portalAdmin;
    if (!isAdmin) {
      const own = (over.actions ?? []).map((action) => labelOf(action));
      await expect(names.sort()).toEqual([t('queue.refresh'), ...own].sort());
    }
    await expect(decision() !== null).toBe(isAdmin);
    await userEvent.click(page().getByRole('link', { name: t('queue.card.back') }));
    await expect(await page().findByRole('heading', { level: 1 })).toHaveTextContent(
      t('queue.title'),
    );
  },
});
/** AC-03 PRT-03 */
export const FactsForExecutor = factsFor(executor, { actions: ['take', 'transfer', 'reject'] });
export const FactsForController = factsFor(controller);
export const FactsForPortalAdmin = factsFor(portalAdmin, {
  ...{ actions: ['transfer', 'reject'], canModerate: true },
});
export const FactsForPlatformAdmin = factsFor(platformAdmin);

const image = () => new File(['abc'], 'a.jpg', { type: 'image/jpeg' });
const chooseFile = async () => {
  const field = form('close').getByLabelText<HTMLInputElement>(t('report.choose'));
  await userEvent.upload(field, image());
  await waitFor(() =>
    expect(form('close').getByRole('button', { name: labelOf('close') })).not.toHaveAttribute(
      'aria-disabled',
    ),
  );
  return field;
};
const columnAt = (width: number, height = 800): Story => ({
  parameters: { windowSize: { width, height } },
  beforeEach: prepare({ ...resolved, status: 'IN_PROGRESS', actions: own.actions }),
  play: async () => {
    await shown();
    await openForm('close');
    await expectColumn();
    await expectButtons();
  },
});
/** AC-06 D-04 */
export const Column360 = columnAt(360, 640);
export const Column767 = columnAt(767);
export const Column768 = columnAt(768);
export const Column1024 = columnAt(1024, 768);
export const Column1280 = columnAt(1280);

const write = (action: FormAction, value: string) =>
  fireEvent.change(comment(action), { target: { value } });
/** AC-06 AC-05: the window keeps its own buttons, and stays over the width. */
export const ConfirmReject: Story = {
  parameters: {
    ...{ ...PHONE, window: true },
    turns: [
      [767, 640],
      [768, 640],
      [1280, 800],
    ],
  },
  args: { me: portalAdmin },
  beforeEach: prepare(undecided),
  play: async () => {
    await openForm('reject');
    await userEvent.selectOptions(
      await form('reject').findByRole('combobox'),
      await form('reject').findByRole('option', { name: /Спам|Spam/ }),
    );
    await write('reject', '444 / 4');
    await sendForm('reject');
    const asked = within(await screen.findByRole('alertdialog'));
    for (const own of asked.getAllByRole('button')) {
      await expect(own.offsetHeight).toBeGreaterThanOrEqual(44);
      await expect(own.offsetWidth).toBeLessThan(200);
    }
    await expect(server.port.act).not.toHaveBeenCalled();
  },
};

/** AC-04 AC-05 AC-NFR-01: every button says whether its form is open; a refresh keeps the form. */
export const RefreshKeepsTheForm: Story = {
  beforeEach: prepare(own),
  play: async () => {
    await shown();
    for (const action of own.actions as FormAction[]) {
      const opener = await button(labelOf(action));
      await expect(opener).toHaveAttribute('aria-expanded', 'false');
      await userEvent.click(opener);
      await expect(opener).toHaveAttribute('aria-expanded', 'true');
      const opened = page().getByRole('form');
      await expect(opened.closest('[data-action]')).toBe(opener.closest('[data-action]'));
      await expectInOrder(opener, opened);
      await expect(comment(action)).toHaveAccessibleDescription(
        t(
          action === 'close' || action === 'reject'
            ? 'queue.form.residentHint'
            : 'queue.form.staffHint',
        ),
      );
      await userEvent.click(form(action).getByRole('button', { name: t('common.cancel') }));
      await expect(opener).toHaveFocus();
    }
    await openForm('close');
    const field = await chooseFile();
    await write('close', '333 / 3');
    const typed = comment('close');
    // Somebody has changed it, and the action is not offered any more.
    server.state.card = { ...own, ...{ version: 3, status: 'OPEN', actions: ['take'] } };
    await press(t('queue.refresh'));
    await waitFor(() => expect(state()).toHaveTextContent(t('complaint.status.OPEN')));
    await expect(field).toBeInTheDocument();
    await expect(typed).toBeInTheDocument();
    await expect(typed).toHaveValue('333 / 3');
    await expect(form('close').getAllByRole('listitem')).toHaveLength(1);
  },
};

/** AC-07: what was on the screen stays there. */
export const RefreshFails: Story = {
  beforeEach: prepare(own),
  play: async () => {
    await shown();
    await openForm('transfer');
    const parts = [reported(), history(), map(), comment('transfer')];
    server.port.getComplaint.mockImplementationOnce(() => refuse(502, 'UPSTREAM_UNAVAILABLE'));
    await press(t('queue.refresh'));
    await expect(await page().findByRole('alert')).toHaveTextContent(t('problem.temporary'));
    for (const part of parts) await expect(part).toBeVisible();
  },
};

const choice = () => within(decision() as HTMLElement).getAllByRole('radio');
/** AC-08 */
export const DecisionKept: Story = {
  args: { me: portalAdmin },
  parameters: {
    turns: [
      [767, 640],
      [768, 640],
      [360, 640],
      [1280, 800],
    ],
  },
  beforeEach: prepare(undecided),
  play: async () => {
    await shown();
    const [first] = choice();
    await userEvent.click(first!);
    await openForm('transfer');
    await userEvent.click(form('transfer').getByRole('button', { name: t('common.cancel') }));
    const { calls } = server.port.getComplaint.mock;
    const before = calls.length;
    await press(t('queue.refresh'));
    await waitFor(() => expect(calls.length).toBeGreaterThan(before));
    await expect(first).toBeInTheDocument();
    await expect(first).toBeChecked();
  },
};
export const DecisionSaved: Story = {
  args: { me: portalAdmin },
  beforeEach: prepare(undecided, (port) =>
    port.moderate.mockImplementationOnce((id) => {
      server.state.card = {
        ...{ ...undecided, moderationStatus: 'APPROVED', moderationVersion: 1 },
        log: [...undecided.log, { at, action: 'moderate', actor: 'STAFF', toStatus: 'OPEN' }],
      };
      return Promise.resolve({ id, moderationVersion: 1 });
    }),
  ),
  play: async () => {
    await shown();
    await press(t('moderation.showAll'));
    await press(t('moderation.save'));
    const saved = await page().findByText(t('moderation.saved'));
    await waitFor(() => expect(saved.closest('[tabindex]') ?? saved).toHaveFocus());
    await waitFor(() => expect(history()).toHaveTextContent(t('moderation.decision')));
  },
};

const longForm = (action: FormAction, me = executor): Story => ({
  parameters: SIZES,
  args: { me },
  beforeEach: prepare(long),
  play: async () => {
    await shown();
    await openForm(action);
    await write(action, UNBROKEN.slice(0, 1000));
    await expectColumn();
  },
});
/** AC-NFR-02 */
export const LongClose = longForm('close');
export const LongRelease = longForm('release');
export const LongTransfer = longForm('transfer');
export const LongReject = longForm('reject');
export const LongResolved: Story = {
  parameters: SIZES,
  beforeEach: prepare(longResolved),
  play: async () => {
    await shown();
    await expect(heading(t('queue.label.evidence'))).toBeVisible();
  },
};

const FIELD = 'main form textarea[name="comment"]';
/** AC-NFR-02: turned with a text, a file and the focus. */
export const TurnedWithDraft: Story = {
  parameters: {
    turns: [
      [1280, 800],
      [360, 640],
      [1280, 800],
    ],
    across: [
      {
        ...{ focus: FIELD, from: [1280, 800], to: [360, 640], then: FIELD },
        on: [{ to: [1280, 800], then: FIELD }],
      },
    ],
  },
  beforeEach: prepare(own),
  play: async () => {
    await shown();
    await openForm('close');
    await chooseFile();
    await userEvent.type(comment('close'), '333 / 3');
    await expect(server.port.getComplaint).toHaveBeenCalledWith(ID, expect.anything());
  },
};
