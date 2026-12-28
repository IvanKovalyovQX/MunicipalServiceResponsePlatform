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
import { MemoryRouter } from 'react-router';
import { expect, screen, within } from 'storybook/test';
import { MyComplaintScreen, MyComplaintsScreen, SignInFirstScreen } from './complaint-screens.tsx';
import { texts, withSession } from './story-kit.tsx';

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
