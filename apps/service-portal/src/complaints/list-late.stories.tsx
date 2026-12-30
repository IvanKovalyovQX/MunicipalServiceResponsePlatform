import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor } from 'storybook/test';
import { portalAdmin } from '../story-kit.tsx';
import {
  answersWith,
  DAY,
  HOUR,
  late,
  MINUTE,
  numbered,
  shownEntries,
  shows,
} from './list-story-kit.tsx';
import {
  button,
  fakeServer,
  ID,
  moment,
  page,
  Pages,
  press,
  refuse,
  setClock,
  setLanguage,
  text as t,
  waiting,
  type FakeServer,
} from './story-kit.tsx';

let server: FakeServer;
let clock: ReturnType<typeof setClock>;
const meta: Meta<typeof Pages> = {
  title: 'Portal/Late complaints',
  component: Pages,
  args: { me: portalAdmin, path: '/complaints' },
  beforeEach: ({ globals }) => {
    setLanguage(globals);
    server = fakeServer();
    clock = setClock();
    return clock.restore;
  },
  render: (args) => <Pages {...args} server={server} />,
};
export default meta;
type Story = StoryObj<{ me: typeof portalAdmin; path: string }>;
const words = /Прострочено|Overdue/;

/** Another zone than that of the computer: the days that have passed are the same. */
const inAuckland = { timeZone: 'Pacific/Auckland' };
const LATE: readonly (readonly [ms: number, uk: string, en: string])[] = [
  [MINUTE, 'Прострочено менше ніж на день', 'Overdue by less than a day'],
  [DAY - MINUTE, 'Прострочено менше ніж на день', 'Overdue by less than a day'],
  [DAY, 'Прострочено на 1 день', 'Overdue by 1 day'],
  [2 * DAY, 'Прострочено на 2 дні', 'Overdue by 2 days'],
  [5 * DAY, 'Прострочено на 5 днів', 'Overdue by 5 days'],
  [11 * DAY, 'Прострочено на 11 днів', 'Overdue by 11 days'],
  [21 * DAY, 'Прострочено на 21 день', 'Overdue by 21 days'],
  [22 * DAY, 'Прострочено на 22 дні', 'Overdue by 22 days'],
];

/** stage1-look-lists AC-06 D-08 SLA-01 */
export const Overdue: Story = {
  beforeEach: () => {
    const items = LATE.map(([ms], index) =>
      late(index + 1, ms, { status: index % 2 ? 'IN_PROGRESS' : 'OPEN', ...inAuckland }),
    );
    shows(server, [late(0, -MINUTE, inAuckland), ...items]);
  },
  play: async ({ args }) => {
    await expect(Intl.DateTimeFormat().resolvedOptions().timeZone).not.toBe(inAuckland.timeZone);
    const isUnrouted = args.path.includes('unrouted');
    const [inTime, ...others] = await shownEntries(
      t(isUnrouted ? 'queue.unrouted' : 'queue.title'),
    );
    await expect(inTime).not.toHaveTextContent(words);
    await expect(others).toHaveLength(LATE.length);
    const isEnglish = document.documentElement.lang === 'en';
    for (const [index, [, uk, en]] of LATE.entries()) {
      const said = [...others[index]!.querySelectorAll('strong')].map((it) => it.textContent);
      await expect(said).toEqual([isEnglish ? en : uk]);
      // Beside the deadline, which stays.
      await expect(others[index]).toHaveTextContent(/Термін до|Deadline/);
    }
  },
};
export const OverduePhone: Story = {
  ...Overdue,
  parameters: { windowSize: { width: 360, height: 640 } },
};
export const OverdueUnrouted: Story = { ...Overdue, args: { path: '/complaints/unrouted' } };

/** stage1-look-lists AC-07 SLA-02 D-10: priority and lateness do not depend on each other. */
export const WhereItIsSaid: Story = {
  beforeEach: () => {
    const card = { ...waiting, status: 'IN_PROGRESS', isPriority: true } as const;
    server = fakeServer({ ...card, dueAt: late(4, 3 * DAY).dueAt });
    shows(server, [
      late(6, 3 * DAY, { status: 'CLOSED', closedAt: '2026-12-29T10:00:00Z' }),
      late(2, 3 * DAY, { status: 'REJECTED' }),
      late(3, 3 * DAY),
      { ...late(4, 3 * DAY, { status: 'IN_PROGRESS', isPriority: true }), id: ID },
    ]);
  },
  play: async () => {
    const all = await shownEntries(t('queue.title'));
    const [closed, rejected, open, taken] = all;
    const priority = t('queue.label.priority');
    await expect(closed).not.toHaveTextContent(words);
    await expect(rejected).not.toHaveTextContent(words);
    await expect(open).toHaveTextContent(t('list.overdue', { count: 3 }));
    await expect(open).not.toHaveTextContent(priority);
    await expect(taken).toHaveTextContent(t('list.overdue', { count: 3 }));
    await expect(taken).toHaveTextContent(priority);
    await userEvent.click(taken!.querySelector('a')!);
    await page().findByRole('link', { name: t('queue.card.back') });
    await expect(await page().findByText(new RegExp(moment(late(4, 3 * DAY).dueAt)))).toBeVisible();
    await expect(screen.getByRole('main').textContent).not.toMatch(words);
  },
};

/** stage1-look-lists AC-07 D-09: the words are of the moment at which the list was read. */
export const ListLeftOpen: Story = {
  beforeEach: () => void shows(server, [late(1, 23 * HOUR), numbered(2)]),
  play: async () => {
    const said = async () => (await shownEntries(t('queue.title')))[0]!.querySelector('strong');
    const [today, tomorrow] = [t('list.overdueToday'), t('list.overdue', { count: 1 })];
    const redraw = async () => {
      await userEvent.click(await button(t('queue.filter.title')));
      await userEvent.click(await button(t('queue.filter.title')));
    };
    await expect(await said()).toHaveTextContent(today);
    clock.pass(2 * HOUR);
    await redraw();
    await expect(await said()).toHaveTextContent(today);
    // A refresh that fails has read nothing.
    server.port.listComplaints.mockImplementationOnce(() => refuse(503, 'SERVICE_UNAVAILABLE'));
    await press(t('queue.refresh'));
    await expect(await page().findByRole('alert')).toHaveTextContent(t('problem.temporary'));
    await expect(await said()).toHaveTextContent(today);
    await press(t('queue.refresh'));
    await waitFor(async () => expect(await said()).toHaveTextContent(tomorrow));
    // Back in the window after another day.
    clock.pass(26 * HOUR);
    server.port.listComplaints.mockImplementation(() =>
      answersWith([late(1, 23 * HOUR), numbered(2)], 'next'),
    );
    window.dispatchEvent(new Event('focus'));
    await waitFor(async () =>
      expect(await said()).toHaveTextContent(t('list.overdue', { count: 2 })),
    );
    clock.pass(26 * HOUR);
    server.port.listComplaints.mockImplementation(() => answersWith([numbered(3)]));
    await press(t('complaint.more'));
    await waitFor(async () =>
      expect(await said()).toHaveTextContent(t('list.overdue', { count: 3 })),
    );
  },
};
