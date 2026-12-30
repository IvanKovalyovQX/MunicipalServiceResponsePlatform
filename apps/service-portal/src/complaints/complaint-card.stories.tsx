import type { StaffComplaint, StaffMe } from '@msrp/contracts';
import { lights, photo, roads, TYPED, UNBROKEN, video } from '@msrp/ui/complaints/story-data';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, waitFor, within } from 'storybook/test';
import {
  COMPLAINT_HELP,
  controller,
  executor,
  expectHelp,
  platformAdmin,
  portalAdmin,
} from '../story-kit.tsx';
import {
  day,
  east,
  electricalWest,
  fakeServer,
  labelOf,
  mine,
  moment,
  never,
  page,
  Pages,
  press,
  refuse,
  setLanguage,
  staffFile,
  text as t,
  theirs,
  waiting,
  west,
  type FakeServer,
} from './story-kit.tsx';

let server: FakeServer;
const meta: Meta<typeof Pages> = {
  title: 'Portal/Complaint card',
  component: Pages,
  parameters: { windows: [[1024, 768]] },
  beforeEach: ({ globals }) => void setLanguage(globals),
  afterEach: ({ globals, args }) => expectHelp(globals, COMPLAINT_HELP[(args.me ?? executor).role]),
  render: (args) => <Pages {...args} server={server} />,
};
export default meta;
type Story = StoryObj<{ me: StaffMe }>;
const prepare = (card: StaffComplaint | null, change?: (server: FakeServer) => void) => () => {
  server = fakeServer(card);
  change?.(server);
};
const heading = () =>
  page().findByRole('heading', { name: t('complaint.pageNumber', { number: 1024 }) });
const fact = (label: string) =>
  page().getByText(label, { selector: 'dt' }).nextElementSibling ?? document.createElement('i');

const LOG: StaffComplaint['log'] = [
  ...mine.log,
  ...(['BLOCKED', 'ACCESS_CHANGED'] as const).map((cause) => ({
    ...({ at: '2026-12-21T09:00:00Z', action: 'release', actor: 'SYSTEM', cause } as const),
    ...({ fromStatus: 'IN_PROGRESS', toStatus: 'OPEN' } as const),
  })),
  {
    ...{ at: '2026-12-21T10:00:00Z', action: 'return', actor: 'STAFF', comment: '111 / 1' },
    ...{ fromStatus: 'IN_PROGRESS', toStatus: 'OPEN' },
  },
  {
    ...{ at: '2026-12-31T22:30:00Z', action: 'transfer', actor: 'STAFF', name: 'Petro Koval' },
    ...{ fromStatus: 'OPEN', toStatus: 'OPEN', comment: '222 / 2' },
    category: { from: lights.name, to: roads.name },
    district: { from: west.name, to: east.name },
    unit: { from: null, to: { ...electricalWest, active: true } },
  },
  {
    ...{ at: '2027-01-02T10:00:00Z', action: 'overdue', actor: 'SYSTEM' },
    ...{ fromStatus: 'OPEN', toStatus: 'OPEN' },
  },
  {
    ...{ at: '2027-01-02T11:00:00Z', action: 'close', actor: 'STAFF', name: 'Petro Koval' },
    ...{ fromStatus: 'IN_PROGRESS', toStatus: 'CLOSED', evidenceCount: 2, comment: '333 / 3' },
  },
];

/** AC-52 PRT-03 AC-NFR-06 */
export const Everything: Story = {
  args: { me: executor },
  beforeEach: prepare({
    ...{ ...mine, status: 'CLOSED', isPriority: true, districtId: east.id, log: LOG, actions: [] },
    ...{
      closedAt: '2027-01-02T11:00:00Z',
      evidence: [staffFile('proof', {}, photo('#a7b77a')), staffFile('film', {}, video)],
    },
    closingComment: '333 / 3',
  }),
  play: async () => {
    await heading();
    // stage1-look-base AC-03: a flag and a word, without the pill of a status.
    const priority = page().getByText(t('queue.label.priority'));
    await expect(priority).toBeVisible();
    await expect(priority.querySelector('svg')).toBeVisible();
    await expect(getComputedStyle(priority)).toMatchObject({
      backgroundColor: 'rgba(0, 0, 0, 0)',
      borderTopWidth: '0px',
    });
    const state = document.querySelector<HTMLElement>('[data-state]');
    for (const text of [
      t('complaint.status.CLOSED'),
      t('complaint.submittedOn', { date: day('2026-12-21T12:00:00Z') }),
      t('complaint.resolvedOn', { date: day('2027-01-02T12:00:00Z') }),
      t('queue.label.deadline', { date: moment('2027-01-03T22:30:00Z') }),
    ]) {
      await expect(state).toHaveTextContent(text);
    }
    await expect(fact(t('queue.filter.category'))).toHaveTextContent(/доріг|Road surfacing/);
    await expect(fact(t('queue.label.object'))).toHaveTextContent(/Центральна, 6|Tsentralna/);
    await expect(fact(t('queue.label.unit'))).toHaveTextContent(/Дорожня служба|Road service/);
    await expect(page().getByText(TYPED)).toBeVisible();
    await expect(page().getAllByText('333 / 3')).toHaveLength(2);
    await expect(fact(t('queue.label.assignee'))).toHaveTextContent(t('queue.assigned.ME'));
    await expect(fact(t('queue.label.subscribers'))).toHaveTextContent('3');
    await expect(fact(t('queue.label.moderation'))).toHaveTextContent(
      t('queue.moderation.PENDING'),
    );
    // Where it is now, not where its object is.
    await expect(fact(t('queue.filter.district'))).toHaveTextContent(/Східний|East/);
    const map = await page().findByRole('img', { name: t('district.map') });
    await expect(map).toHaveAttribute('data-object', 'house');
    await expect(page().getByRole('list', { name: t('queue.label.files') })).toBeVisible();
    await expect(page().getByRole('list', { name: t('queue.label.evidence') })).toBeVisible();
    const history = page().getByRole('list', { name: t('queue.label.history') });
    const items = within(history).getAllByRole('listitem');
    await expect(items).toHaveLength(8);
    for (const [index, key] of (
      [
        'submit',
        'take',
        'BLOCKED',
        'ACCESS_CHANGED',
        'return',
        'transfer',
        'overdue',
        'close',
      ] as const
    ).entries()) {
      await expect(items[index]).toHaveTextContent(t(`queue.log.${key}`));
    }
    await expect(items[1]).toHaveTextContent(executor.name);
    await expect(items[2]).toHaveTextContent(t('queue.log.system'));
    await expect(items[4]).toHaveTextContent('111 / 1');
    await expect(items[4]).toHaveTextContent(t('queue.log.staff'));
    await expect(items[5]).toHaveTextContent('222 / 2');
    await expect(items[5]).toHaveTextContent('Petro Koval');
    await expect(items[5]).toHaveTextContent(/Освітлення → Покриття|Lighting → Road surfacing/);
    await expect(items[5]).toHaveTextContent(/Західний район → Східний|West District → East/);
    await expect(items[5]).toHaveTextContent('2027');
    await expect(items[5]).toHaveTextContent('00:30');
    await expect(items[5]).toHaveTextContent(t('queue.log.noUnit'));
    await expect(items[7]).toHaveTextContent(t('queue.log.files', { number: 2 }));
  },
};

const PHONE_AND_COMPUTER = {
  windows: [
    [360, 640],
    [1280, 800],
  ],
};
/** AC-52: a hidden object is not on the map, but its address is known. */
export const ObjectHidden: Story = {
  parameters: PHONE_AND_COMPUTER,
  beforeEach: prepare(mine, ({ port }) =>
    port.getObject.mockImplementation(() => refuse(404, 'NOT_FOUND')),
  ),
  play: async () => {
    await expect(await page().findByText(t('queue.card.objectGone'))).toBeVisible();
    await expect(fact(t('queue.label.object'))).toHaveTextContent('6');
  },
};

/** spec 4.8: what cannot be shown right now is said, and the rest is there. */
export const PartsMissing: Story = {
  parameters: PHONE_AND_COMPUTER,
  beforeEach: prepare(
    {
      ...{ ...theirs, assignee: { isMe: false }, unit: { id: 'west-road' } },
      ...{ files: [], filesUnavailable: true, namesUnavailable: true, unitsUnavailable: true },
    },
    ({ port }) => port.getObject.mockImplementation(() => refuse(502, 'UPSTREAM_UNAVAILABLE')),
  ),
  play: async () => {
    for (const key of [
      'queue.card.noMap',
      'queue.card.noNames',
      'complaint.filesUnavailable',
    ] as const) {
      await expect(await page().findByText(t(key))).toBeVisible();
    }
    await expect(fact(t('queue.label.assignee'))).toHaveTextContent(t('queue.assigned.unknown'));
    await expect(fact(t('queue.label.unit'))).toHaveTextContent(t('queue.assigned.unknown'));
  },
};

/** stage1-look-staff-complaint AC-03: without a unit, or with one that works no more. */
export const NoUnit: Story = {
  beforeEach: prepare({ ...waiting, unit: null }),
  play: async () => {
    await page().findByRole('heading', { name: t('queue.label.history') });
    await expect(fact(t('queue.label.unit'))).toHaveTextContent(t('queue.log.noUnit'));
  },
};
export const InactiveUnit: Story = {
  beforeEach: prepare({ ...waiting, unit: { ...waiting.unit!, active: false } }),
  play: async () => {
    await page().findByRole('heading', { name: t('queue.label.history') });
    await expect(fact(t('queue.label.unit'))).toHaveTextContent(/\((неактивний|inactive)\)$/);
  },
};

/** AC-56 LIF-07: with the reason and the comment. */
export const Rejected: Story = {
  beforeEach: prepare({
    ...{ ...mine, status: 'REJECTED', actions: [] },
    rejection: { reason: { code: 'SPAM', name: { uk: 'Спам', en: 'Spam' } }, comment: '444 / 4' },
  }),
  play: async () => {
    await expect(await page().findByText(/Спам|Spam/)).toBeVisible();
    await expect(page().getByText('444 / 4')).toBeVisible();
  },
};

/** AC-NFR-05: a text without a place to break the line. */
export const LongTexts: Story = {
  beforeEach: prepare({
    ...{ ...theirs, description: UNBROKEN, closingComment: UNBROKEN.slice(0, 1000) },
    assignee: { isMe: false, name: 'Олександра-Вікторія'.repeat(5) },
    log: [{ ...LOG[4], comment: UNBROKEN.slice(0, 1000) } as StaffComplaint['log'][number]],
  }),
};

export const NotAvailable: Story = {
  beforeEach: prepare(null),
  play: async () => {
    await expect(await page().findByRole('alert')).toHaveTextContent(t('queue.card.notFound'));
    const back = page().getByRole('link', { name: t('queue.card.back') });
    await expect(back).toHaveAttribute('href', '/complaints');
  },
};
/** AC-NFR-03: the heading comes only with the complaint. */
export const Loading: Story = {
  beforeEach: prepare(mine, ({ port }) => port.getComplaint.mockImplementation(never)),
  play: async () => {
    await expect(page().getByRole('status')).toHaveTextContent(t('common.loading'));
    await expect(page().queryByRole('heading')).toBeNull();
  },
};
export const Failed: Story = {
  beforeEach: prepare(mine, ({ port }) =>
    port.getComplaint.mockImplementationOnce(() => refuse(502, 'UPSTREAM_UNAVAILABLE')),
  ),
  play: async () => {
    await expect(await page().findByRole('alert')).toHaveTextContent(t('problem.temporary'));
    await press(t('state.retry'));
    await heading();
  },
};

const offers = (me: StaffMe, card: StaffComplaint): Story => ({
  args: { me },
  beforeEach: prepare(card),
  play: async () => {
    await heading();
    const names = page()
      .getAllByRole('button')
      .map(({ textContent }) => textContent)
      .filter((name) => name !== t('queue.refresh'));
    await expect(names.sort()).toEqual(card.actions.map(labelOf).sort());
  },
});
/** AC-53 ROLE-01 D-04: exactly what the server allows. */
export const ExecutorOnWaiting = offers(executor, waiting);
export const ExecutorOnOwn = offers(executor, mine);
export const ExecutorOnTaken = offers(executor, theirs);
export const ControllerOnTaken = offers(controller, theirs);
export const PlatformAdminOnWaiting = offers(platformAdmin, { ...waiting, actions: [] });
export const PortalAdminOnWaiting = offers(portalAdmin, {
  ...{ ...waiting, actions: ['transfer', 'reject'] },
});
export const PortalAdminOnTaken = offers(portalAdmin, {
  ...{ ...theirs, actions: ['release', 'transfer', 'reject'] },
});
export const ControllerOnWaiting = offers(controller, { ...waiting, actions: [] });
export const PlatformAdminOnTaken = offers(platformAdmin, theirs);

/** AC-62: the card changes only when the person asks or comes back. */
export const RefreshedOnRequest: Story = {
  beforeEach: prepare(waiting),
  play: async () => {
    await heading();
    server.state.card = theirs;
    window.dispatchEvent(new Event('focus'));
    await waitFor(() => expect(fact(t('queue.label.assignee'))).toHaveTextContent('Petro Koval'));
    await expect(server.port.getComplaint).toHaveBeenCalledTimes(2);
    // AC-NFR-04: read out when a person asked for it, and only then.
    await expect(page().getByRole('status')).toBeEmptyDOMElement();
    await press(t('queue.refresh'));
    await waitFor(() =>
      expect(page().getByRole('status')).toHaveTextContent(t('complaint.status.IN_PROGRESS')),
    );
    // Once it is not true any more, it must not stay in the hidden text.
    server.state.card = { ...waiting, version: 3 };
    window.dispatchEvent(new Event('focus'));
    await waitFor(() =>
      expect(document.querySelector('[data-state]')).toHaveTextContent(t('complaint.status.OPEN')),
    );
    await expect(page().getByRole('status')).toBeEmptyDOMElement();
    server.state.card = null;
    await press(t('queue.refresh'));
    // What was read before is no longer shown.
    await expect(await page().findByRole('alert')).toHaveTextContent(t('queue.card.notFound'));
    await expect(screen.queryByText(TYPED)).toBeNull();
    // AC-NFR-03: the button that was pressed is gone.
    await expect(page().getByRole('heading', { level: 1 })).toHaveFocus();
  },
};

const FIRST = '2026-12-22T10:00:00Z';
const SECOND = '2026-12-24T10:00:00Z';
const REOPENED: StaffComplaint = {
  ...{ ...waiting, reopened: true, moderationStatus: 'TEXT_HIDDEN', moderationVersion: 2 },
  earlierEvidence: [
    {
      ...{ closedAt: SECOND, closingComment: '444 / 4' },
      files: [staffFile('new', {}, photo('#a7b77a'))],
    },
    {
      ...{ closedAt: FIRST, closingComment: '333 / 3' },
      files: [staffFile('old', { isHidden: true }, photo('#7c9a92')), staffFile('film', {}, video)],
    },
  ],
  log: [
    ...LOG.slice(0, 1),
    {
      ...{ at: '2026-12-23T10:00:00Z', action: 'reopen', actor: 'RESIDENT' },
      ...{ fromStatus: 'CLOSED', toStatus: 'OPEN', reopenReason: '555 / 5' },
    },
    {
      ...{ at: '2026-12-23T11:00:00Z', action: 'moderate', actor: 'STAFF', name: 'Petro Koval' },
      ...{ toStatus: 'OPEN', comment: '666 / 6' },
      changes: [
        { target: 'TEXT', from: 'SHOWN', to: 'HIDDEN' },
        { target: 'EVIDENCE', fileId: 'old', from: 'SHOWN', to: 'HIDDEN' },
      ],
    },
  ],
};
/** stage1-moderation AC-51 AC-54 LIF-10 DF-14: read by an executor, who decides nothing. */
export const Reopened: Story = {
  args: { me: executor },
  beforeEach: prepare(REOPENED),
  play: async () => {
    await heading();
    const state = document.querySelector<HTMLElement>('[data-state]');
    await expect(state).toHaveTextContent(t('reopening.mark'));
    await expect(page().queryByRole('form', { name: t('moderation.title') })).toBeNull();
    await expect(page().queryByRole('heading', { name: t('moderation.title') })).toBeNull();
    const evidence = page().getByRole('heading', { name: t('visibility.earlier') }).parentElement!;
    const rounds = within(evidence).getAllByRole('heading', { level: 3 });
    await expect(rounds.map(({ textContent }) => textContent)).toEqual(
      [SECOND, FIRST].map((time) => t('complaint.resolvedOn', { date: day(time) })),
    );
    const [second, first] = rounds.map(({ parentElement }) => parentElement);
    await expect(second).toHaveTextContent('444 / 4');
    await expect(second).not.toHaveTextContent(t('moderation.state.HIDDEN'));
    await expect(first).toHaveTextContent('333 / 3');
    const [old, film] = within(first!).getAllByRole('listitem');
    await expect(old).toHaveTextContent(t('moderation.state.HIDDEN'));
    await expect(film).not.toHaveTextContent(t('moderation.state.HIDDEN'));
    const history = within(page().getByRole('list', { name: t('queue.label.history') }));
    const [, reopen, decision] = history.getAllByRole('listitem');
    await expect(reopen).toHaveTextContent(t('reopening.byResident'));
    await expect(reopen).toHaveTextContent('555 / 5');
    await expect(decision).toHaveTextContent(t('moderation.decision'));
    await expect(decision).toHaveTextContent('Petro Koval');
    await expect(decision).toHaveTextContent('666 / 6');
    const [from, to] = [t('moderation.state.SHOWN'), t('moderation.state.HIDDEN')];
    const file = [
      ...[t('queue.label.evidence'), t('complaint.resolvedOn', { date: day(FIRST) })],
      t('complaint.photo', { number: 1, total: 1 }),
    ].join(' · ');
    for (const name of [t('queue.label.description'), file]) {
      await expect(decision).toHaveTextContent(t('moderation.change', { name, from, to }));
    }
  },
};
