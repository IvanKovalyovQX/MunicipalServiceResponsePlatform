import {
  closedItem,
  earlierRounds,
  failedItem,
  ownItem,
  ownPage,
  page,
  photo,
  ready,
  rejectedItem,
  rejectedPage,
  reopenedPage,
  resolvedPage,
  TYPED,
  UNBROKEN,
} from '@msrp/ui/complaints/story-data';
import { ApiError } from '@msrp/ui/http';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { expect, screen, userEvent, within } from 'storybook/test';
import { MyComplaintScreen, MyComplaintsScreen, SignInFirstScreen } from './complaint-screens.tsx';
import { COMPUTER, PHONE, texts, withSession } from './story-kit.tsx';

let t: ReturnType<typeof texts>;
const meta: Meta = {
  title: 'Citizen/My complaints',
  decorators: [
    withSession({}),
    (Story) => (
      <MemoryRouter initialEntries={['/my-complaints/own']}>
        <Story />
      </MemoryRouter>
    ),
  ],
  beforeEach: ({ globals }) => {
    t = texts(globals);
  },
};
export default meta;
type Story = StoryObj;
const main = () => within(screen.getByRole('main'));
const failure = (status: number, code: ApiError['code']) => ({
  ...{ status: 'error' as const, error: new ApiError(status, code), retry: () => undefined },
});

/** stage1-complaints AC-70 HIS-06 */
export const List: Story = {
  render: () => (
    <MyComplaintsScreen value={ready(page([ownItem, rejectedItem, failedItem, closedItem]))} />
  ),
  play: async () => {
    const header = within(screen.getByRole('banner'));
    await expect(header.getByRole('link', { name: t('complaint.mine') })).toBeVisible();
    const entries = main().getAllByRole('listitem');
    await expect(entries).toHaveLength(4);
    for (const [index, { id, number, status }] of [
      ...[ownItem, rejectedItem, failedItem, closedItem].entries(),
    ]) {
      const entry = entries[index]!;
      await expect(
        within(entry).getByRole('link', { name: t('complaint.pageNumber', { number }) }),
      ).toHaveAttribute('href', `/my-complaints/${id}`);
      await expect(entry).toHaveTextContent(t(`complaint.status.${status}`));
    }
    await expect(entries[2]).toHaveTextContent(t('complaint.allFailed'));
  },
};
/** stage1-look-complaints AC-05: each is a card, and opens by its number only. */
const cardsIn = (parameters: typeof PHONE | typeof COMPUTER): Story => ({
  parameters: {
    ...parameters,
    header: true,
    forced: true,
    windows: [
      [320, 568],
      [640, 400],
    ],
  },
  render: () => (
    <MyComplaintsScreen
      value={ready(
        page([ownItem, rejectedItem, failedItem, closedItem], {
          ...{ hasMore: true, onMore: () => undefined },
        }),
      )}
    />
  ),
  play: async () => {
    const isPhone = parameters === PHONE;
    const boxes: DOMRect[] = [];
    for (const card of main().getAllByRole('listitem')) {
      await expect(getComputedStyle(card).borderTopWidth).toBe('1px');
      await expect(within(card).getAllByRole('link')).toHaveLength(1);
      // AC-NFR-03: the link itself, not only the line around it.
      const link = within(card).getByRole('link').getBoundingClientRect();
      await expect(link.height).toBeGreaterThanOrEqual(44);
      boxes.push(card.getBoundingClientRect());
    }
    for (const [index, { top, width }] of boxes.entries()) {
      await expect(width).toBe(isPhone ? 328 : 640);
      const last = boxes[index - 1];
      if (last) await expect(top - last.bottom).toBeGreaterThanOrEqual(8);
    }
    const more = main().getByRole('button', { name: t('complaint.more') });
    if (isPhone) await expect(more.getBoundingClientRect().width).toBe(328);
  },
});
export const CardsOnPhone = cardsIn(PHONE);
export const CardsOnComputer = cardsIn(COMPUTER);
/** AC-05: the button goes with the last page, and the first new entry has the focus. */
export const LastPage: Story = {
  parameters: PHONE,
  render: function Pages() {
    const [count, setCount] = useState(15);
    const more = { hasMore: count < 30, onMore: () => setCount(30) };
    return <MyComplaintsScreen value={ready(page(many.slice(0, count), more))} />;
  },
  play: async () => {
    main()
      .getByRole('button', { name: t('complaint.more') })
      .focus();
    await userEvent.keyboard('{Enter}');
    const entries = main().getAllByRole('listitem');
    await expect(entries).toHaveLength(30);
    const link = within(entries[15]!).getByRole('link');
    await expect(link).toHaveFocus();
    const { top, bottom } = link.getBoundingClientRect();
    await expect(top).toBeGreaterThanOrEqual(0);
    await expect(bottom).toBeLessThanOrEqual(innerHeight);
  },
};
const many = Array.from({ length: 60 }, (_, index) => ({ ...ownItem, id: `n${index}` }));
/** stage1-look-object AC-07 AC-08: with the keyboard the button stays in sight, after a click not. */
export const ShowMore: Story = {
  parameters: { windowSize: { width: 360, height: 640 } },
  render: function Pages() {
    const [count, setCount] = useState(15);
    const more = { hasMore: true, onMore: () => setCount(count + 15) };
    return <MyComplaintsScreen value={ready(page(many.slice(0, count), more))} />;
  },
  play: async () => {
    const button = main().getByRole('button', { name: t('complaint.more') });
    const box = () => button.getBoundingClientRect();
    button.scrollIntoView({ block: 'center' });
    const before = scrollY;
    await userEvent.click(button);
    await expect(main().getAllByRole('listitem')).toHaveLength(30);
    await expect(scrollY).toBe(before);
    await expect(box().top).toBeGreaterThan(innerHeight);
    button.focus();
    await userEvent.keyboard('{Enter}');
    await expect(main().getAllByRole('listitem')).toHaveLength(45);
    await expect(button).toHaveFocus();
    await expect(box().top).toBeGreaterThanOrEqual(0);
    await expect(box().bottom).toBeLessThanOrEqual(innerHeight);
  },
};
export const EmptyList: Story = {
  render: () => <MyComplaintsScreen value={ready(page([]))} />,
  play: async () => {
    await expect(main().getByText(t('complaint.mineEmpty'))).toBeVisible();
  },
};
export const ListLoading: Story = {
  render: () => <MyComplaintsScreen value={{ status: 'loading' }} />,
};
export const ListFailed: Story = {
  render: () => <MyComplaintsScreen value={failure(502, 'UPSTREAM_UNAVAILABLE')} />,
  play: async () => {
    await expect(main().getByRole('button', { name: t('state.retry') })).toBeVisible();
  },
};
/** AC-70 AUTH-05: signing in leads back to this very page. */
export const Guest: Story = {
  parameters: { card: false },
  decorators: [withSession({ me: null })],
  render: () => <SignInFirstScreen />,
  play: async () => {
    await expect(main().getByText(t('complaint.mineGuest'))).toBeVisible();
    await expect(main().getByRole('link', { name: t('auth.signIn') })).toHaveAttribute(
      'href',
      `/sign-in?returnTo=${encodeURIComponent('/my-complaints/own')}`,
    );
  },
};

/** AC-70: files in every state. */
export const OwnPage: Story = {
  render: () => <MyComplaintScreen value={ready(ownPage)} />,
  play: async () => {
    await expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      t('complaint.pageNumber', { number: ownPage.number }),
    );
    await expect(main().getByText(TYPED)).toBeVisible();
    await expect(
      main().getByRole('img', { name: t('complaint.photo', { number: 1, total: 3 }) }),
    ).toBeVisible();
    await expect(main().getByText(t('report.failure.DAMAGED'))).toBeVisible();
    await expect(main().getByText(t('complaint.someFailed'))).toBeVisible();
  },
};
export const Rejected: Story = {
  render: () => <MyComplaintScreen value={ready(rejectedPage)} />,
  play: async () => {
    const { reason, comment } = rejectedPage.rejection!;
    const name = t('app.language') === 'Language' ? reason.name.en : reason.name.uk;
    await expect(main().getByText(t('complaint.rejectionReason', { reason: name }))).toBeVisible();
    await expect(main().getByText(comment)).toBeVisible();
  },
};
/** HIS-03 */
export const Resolved: Story = {
  render: () => <MyComplaintScreen value={ready(resolvedPage)} />,
  play: async () => {
    await expect(main().getByRole('heading', { name: t('complaint.evidence') })).toBeVisible();
    await expect(main().getByRole('list', { name: t('complaint.evidence') })).toBeVisible();
    await expect(main().getByText(resolvedPage.closingComment!)).toBeVisible();
  },
};
/** AC-NFR-06 */
export const LongText: Story = {
  render: () => <MyComplaintScreen value={ready({ ...ownPage, description: UNBROKEN })} />,
};
export const FilesUnavailable: Story = {
  render: () => (
    <MyComplaintScreen value={ready({ ...ownPage, files: [], filesUnavailable: true })} />
  ),
  play: async () => {
    await expect(main().getByText(t('complaint.filesUnavailable'))).toBeVisible();
    await expect(main().getByText(TYPED)).toBeVisible();
  },
};
/** AC-70: the same for a complaint of somebody else. */
export const NotFound: Story = {
  render: () => <MyComplaintScreen value={failure(404, 'NOT_FOUND')} />,
  play: async () => {
    await expect(main().getByRole('alert')).toHaveTextContent(t('complaint.notFound'));
  },
};

/** stage1-moderation AC-48 D-12 PRV-04: only the author is told, and never why. */
export const HiddenParts: Story = {
  render: () => (
    <MyComplaintScreen
      value={ready({
        ...{ ...resolvedPage, descriptionHidden: true },
        files: [
          { ...photo(), status: 'READY', isHidden: true },
          { ...photo('#a7b77a'), status: 'READY' },
        ],
        evidence: [{ ...photo(), isHidden: true }, photo('#a7b77a')],
      })}
    />
  ),
  play: async () => {
    const mark = t('visibility.notPublic');
    await expect(main().getByText(TYPED)).toBeVisible();
    await expect(main().getAllByText(mark)).toHaveLength(3);
    for (const name of [t('report.files'), t('complaint.evidence')]) {
      const [hidden, shown] = within(main().getByRole('list', { name })).getAllByRole('listitem');
      await expect(within(hidden!).getByRole('img')).toBeVisible();
      await expect(hidden).toHaveTextContent(mark);
      await expect(shown).not.toHaveTextContent(mark);
    }
  },
};
/** AC-51 LIF-10: with the comments of the staff and the own reasons. */
export const Reopened: Story = {
  render: () => <MyComplaintScreen value={ready(reopenedPage)} />,
  play: async () => {
    const section = main().getByRole('heading', { name: t('visibility.earlier') }).parentElement!;
    const rounds = within(section)
      .getAllByRole('heading', { level: 3 })
      .map(({ parentElement }) => parentElement);
    await expect(rounds).toHaveLength(2);
    for (const [index, { closingComment, reopenReason }] of earlierRounds.entries()) {
      if (closingComment) await expect(rounds[index]).toHaveTextContent(closingComment);
      await expect(rounds[index]).toHaveTextContent(t('reopening.reason'));
      await expect(rounds[index]).toHaveTextContent(reopenReason!);
    }
    await expect(rounds[1]).not.toHaveTextContent(t('complaint.comment'));
  },
};
/** AC-53 DF-18: to the object, and to nowhere while the city is switched off. */
export const ObjectLink: Story = {
  render: () => <MyComplaintScreen value={ready(ownPage)} />,
  play: async ({ globals }) => {
    const name = ownPage.object.title[globals.locale === 'en' ? 'en' : 'uk'];
    const href = main()
      .getByRole('link', { name: new RegExp(name) })
      .getAttribute('href');
    await expect(href).toContain('house');
  },
};
export const ObjectWithoutLink: Story = {
  render: () => (
    <MyComplaintScreen value={ready({ ...ownPage, districtId: undefined, objectId: undefined })} />
  ),
  play: async ({ globals }) => {
    const name = ownPage.object.title[globals.locale === 'en' ? 'en' : 'uk'];
    await expect(main().getByText(new RegExp(name))).toBeVisible();
    await expect(main().queryByRole('link', { name: new RegExp(name) })).toBeNull();
  },
};
