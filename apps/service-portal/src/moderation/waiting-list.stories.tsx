import type { ModerationItem, StaffMe } from '@msrp/contracts';
import { open, roads } from '@msrp/ui/complaints/story-data';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import {
  address,
  fakeServer,
  never,
  page,
  Pages,
  press,
  refuse,
  rows,
  setLanguage,
  text as t,
  type FakeServer,
} from '../complaints/story-kit.tsx';
import { LIST_LOOK } from '../complaints/list-story-kit.tsx';
import { expectHelp, portalAdmin } from '../story-kit.tsx';

let server: FakeServer;
const meta: Meta<typeof Pages> = {
  title: 'Portal/Moderation list',
  component: Pages,
  parameters: { windows: [[1024, 768]] },
  beforeEach: ({ globals }) => void setLanguage(globals),
  afterEach: ({ globals }) => expectHelp(globals, 'complaints-portal-admin'),
  args: { me: portalAdmin, path: '/moderation' },
  render: (args) => <Pages {...args} server={server} />,
};
export default meta;
type Story = StoryObj<{ me: StaffMe }>;

const HOUR = 3_600_000;
const item = (
  index: number,
  hours: number,
  over: Partial<ModerationItem> = {},
): ModerationItem => ({
  id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
  ...{ number: 1000 + index, status: 'OPEN', object: open.object, districtId: 'west' },
  ...{ category: { id: roads.id, name: roads.name }, timeZone: 'Europe/Kyiv' },
  createdAt: new Date(Date.now() - hours * HOUR - 60_000).toISOString(),
  ...{ filesProcessing: false, ...over },
});
const prepare = (change: (port: FakeServer['port']) => void) => () => {
  server = fakeServer();
  change(server.port);
};
const answers = (items: ModerationItem[], nextCursor: string | null = null) =>
  Promise.resolve({ items, nextCursor });
const entries = () => rows(page().getByRole('table'));
const news = () => page().getByRole('status');

/** stage1-moderation AC-43 PRV-04 W-07 */
export const Waiting: Story = {
  beforeEach: prepare(({ listModeration }) =>
    listModeration.mockImplementation(() =>
      answers([
        item(1, 72),
        item(2, 47, { status: 'CLOSED' }),
        item(3, 3, { filesProcessing: true }),
      ]),
    ),
  ),
  play: async () => {
    const list = await page().findByRole('table', { name: t('queue.label.moderation') });
    await expect(page().getByText(t('moderation.intro'))).toBeVisible();
    await expect(news()).toHaveTextContent(t('queue.shown', { number: 3 }));
    const [first, second, third] = rows(list);
    const columns = within(list).getAllByRole('columnheader');
    await expect(columns.map((it) => it.textContent)).toEqual([
      ...[t('complaint.page'), t('queue.filter.status'), t('list.place'), t('list.dates')],
    ]);
    await expect(page().getByText(t('list.oldestFirst'))).toBeVisible();
    await expect(first?.children[3]).toHaveTextContent(t('moderation.waitingDays', { number: 3 }));
    await expect(third?.children[1]).toHaveTextContent(t('moderation.filesProcessing'));
    // It has no deadline, so nothing here is late.
    await expect(list).not.toHaveTextContent(/Прострочено|Overdue/);
    await expect(first).toHaveTextContent(t('moderation.waitingDays', { number: 3 }));
    await expect(first).toHaveTextContent(t('complaint.status.OPEN'));
    await expect(first).toHaveTextContent(
      document.documentElement.lang === 'en' ? 'Tsentralna Street, 6' : 'вулиця Центральна, 6',
    );
    await expect(first).not.toHaveTextContent(t('moderation.filesProcessing'));
    await expect(second).toHaveTextContent(t('moderation.waitingHours', { number: 47 }));
    await expect(second).toHaveTextContent(t('complaint.status.CLOSED'));
    await expect(third).toHaveTextContent(t('moderation.waitingHours', { number: 3 }));
    await expect(third).toHaveTextContent(t('moderation.filesProcessing'));
    // To the card, and from there back here.
    await userEvent.click(within(first!).getByRole('link'));
    const back = await page().findByRole('link', { name: t('queue.card.back') });
    await userEvent.click(back);
    await waitFor(() => expect(address.current).toBe('/moderation'));
    await page().findByRole('table');
    // Beside the link, and back with the browser.
    await userEvent.click(rows(page().getByRole('table'))[0]!.querySelector('td')!);
    await page().findByRole('link', { name: t('queue.card.back') });
    address.back();
    await waitFor(() => expect(page().getByRole('table')).toBeVisible());
    await expect(address.current).toBe('/moderation');
  },
};
/** stage1-look-lists AC-02 D-13 */
export const WaitingPhone: Story = {
  parameters: { windowSize: { width: 360, height: 640 } },
  beforeEach: prepare(({ listModeration }) =>
    listModeration.mockImplementation(() =>
      answers([item(1, 72), item(3, 3, { filesProcessing: true })]),
    ),
  ),
  play: async () => {
    const list = await page().findByRole('list', { name: t('queue.label.moderation') });
    await expect(page().queryByRole('table')).toBeNull();
    await expect(page().getByText(t('list.oldestFirst'))).toBeVisible();
    const [first, second] = within(list).getAllByRole('listitem');
    for (const fact of [
      ...[t('complaint.pageNumber', { number: 1001 }), t('complaint.status.OPEN')],
      ...[t('moderation.waitingDays', { number: 3 }), /Подано|Submitted/],
      ...[/Покриття доріг|Road surfacing/, /Центральна, 6|Tsentralna Street, 6/],
    ]) {
      await expect(first).toHaveTextContent(fact);
    }
    await expect(second).toHaveTextContent(t('moderation.filesProcessing'));
    const { height } = within(first!).getByRole('link').getBoundingClientRect();
    await expect(height).toBeGreaterThanOrEqual(43.9);
  },
};
/** stage1-look-lists AC-NFR-01 AC-NFR-02 AC-03: windows, long names, focus and a real mouse. */
export const WaitingLook: Story = {
  parameters: {
    ...LIST_LOOK,
    presses: true,
    across: [
      {
        ...{ focus: 'main [data-entry]:nth-child(2) a', from: [1280, 800], to: [1023, 768] },
        ...{ then: 'main [data-entry]:nth-child(2) a' },
        on: [{ to: [1024, 768], then: 'main [data-entry]:nth-child(2) a' }],
      },
    ],
  },
  beforeEach: prepare(({ listModeration }) => {
    const wide = { uk: 'W'.repeat(100), en: 'W'.repeat(100) };
    const long = item(1, 72, {
      ...{ category: { id: 'long', name: wide }, filesProcessing: true },
      object: { type: 'BUILDING', title: wide, detail: wide, districtName: wide },
    });
    listModeration.mockImplementation((cursor) =>
      cursor ? answers([item(3, 1)]) : answers([long, item(2, 50)], 'next'),
    );
  }),
  play: async () => {
    await expect(await page().findByRole('table')).toHaveTextContent('W'.repeat(100));
  },
};
export const Empty: Story = {
  beforeEach: prepare(() => undefined),
  play: async () => {
    await waitFor(() => expect(news()).toHaveTextContent(t('moderation.empty')));
    await expect(page().queryByRole('list')).toBeNull();
    await expect(page().queryByRole('table')).toBeNull();
  },
};
export const Loading: Story = {
  beforeEach: prepare(({ listModeration }) => listModeration.mockImplementation(never)),
  play: async () => {
    await expect(news()).toHaveTextContent(t('common.loading'));
  },
};
/** AC-NFR-03: the focus goes to the place of the result. */
export const Unavailable: Story = {
  beforeEach: prepare(({ listModeration }) =>
    listModeration.mockImplementationOnce(() => refuse(502, 'UPSTREAM_UNAVAILABLE')),
  ),
  play: async () => {
    await userEvent.click(await screen.findByRole('button', { name: t('state.retry') }));
    await expect(news()).toHaveFocus();
    await waitFor(() => expect(news()).toHaveTextContent(t('moderation.empty')));
  },
};
export const MorePages: Story = {
  beforeEach: prepare(({ listModeration }) =>
    listModeration.mockImplementation((cursor) =>
      cursor ? answers([item(3, 1)]) : answers([item(1, 72), item(2, 50)], 'next'),
    ),
  ),
  play: async () => {
    await press(t('complaint.more'));
    await waitFor(() => expect(entries()).toHaveLength(3));
    await expect(server.port.listModeration.mock.lastCall?.[0]).toBe('next');
    await expect(within(entries()[2]!).getByRole('link')).toHaveFocus();
    server.port.listModeration.mockImplementation(() => refuse(502, 'UPSTREAM_UNAVAILABLE'));
    await press(t('queue.refresh'));
    await expect(await page().findByRole('alert')).toHaveTextContent(t('problem.temporary'));
    await expect(entries()).toHaveLength(3);
  },
};
