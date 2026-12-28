import type { GeoObject, Me, PublicComplaint } from '@msrp/contracts';
import {
  closed,
  closedPage,
  followed,
  open,
  ownItem,
  publicPage,
  resolvedPage,
  TYPED,
} from '@msrp/ui/complaints/story-data';
import { ApiError } from '@msrp/ui/http';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router';
import { expect, screen, spyOn, userEvent, waitFor, within } from 'storybook/test';
import { ComplaintPage, MyComplaintPage } from './complaint-pages.tsx';
import { reopenDrafts } from './reopen-draft.ts';
import { ComplaintsOfObject } from './object-complaints.tsx';
import { api, SessionProvider, useSetMe } from './session.tsx';
import { SitePage } from './site-header.tsx';
import { resident, texts } from './story-kit.tsx';

/** The screens together with their requests: what is asked for, by whom and how often. */
let t: ReturnType<typeof texts>;
const house: GeoObject = {
  ...{ id: 'house', cityId: 'city', districtId: 'west', type: 'BUILDING' },
  ...{ status: 'ACTIVE', title: open.object.title, detail: null },
  ...{ districtName: open.object.districtName, bbox: [0, 0, 1, 1] },
};
/** Lets a story go somewhere, and sign somebody else in, as the pages of the account do. */
let site: { go: (to: string | -1) => void; signIn: (me: Me | null) => Promise<void> };
function Bridge() {
  const navigate = useNavigate();
  const setMe = useSetMe();
  useEffect(() => {
    site = {
      go: (to) => void (to === -1 ? navigate(-1) : navigate(to)),
      signIn: (me) => {
        fake.getMe.mockImplementation(() => answer(me));
        return setMe(me);
      },
    };
  });
  return null;
}
function Site({ path }: { path: string }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 300_000 } } }),
  );
  const place = { cityId: 'city', districtId: 'west' };
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <SessionProvider>
          <Bridge />
          <Routes>
            <Route path="/complaints/:id" element={<ComplaintPage />} />
            <Route path="/my-complaints/:id" element={<MyComplaintPage />} />
            <Route
              path="*"
              element={
                <SitePage title={open.object.title.en.replace(/\D/g, '')}>
                  <ComplaintsOfObject place={place} object={house} />
                </SitePage>
              }
            />
          </Routes>
        </SessionProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const answer = <T,>(value: T) => Promise.resolve(value);
const page = <T,>(items: T[], nextCursor: string | null = null) => answer({ items, nextCursor });
const missing = () => Promise.reject(new ApiError(404, 'NOT_FOUND'));
const follows = () => answer({ ...followed, id: 'open' });
const fakeApi = () => ({
  getMe: spyOn(api, 'getMe').mockImplementation(() => answer(resident)),
  objectHistory: spyOn(api, 'objectHistory').mockImplementation((_id, cursor) =>
    cursor ? page([open]) : page([closed], 'next'),
  ),
  getComplaint: spyOn(api, 'getComplaint').mockImplementation((id) =>
    answer(id === closed.id ? closedPage : publicPage),
  ),
  ownComplaints: spyOn(api, 'ownComplaints').mockImplementation(() => page([ownItem])),
  getSubscription: spyOn(api, 'getSubscription').mockImplementation(() =>
    answer({ own: false, subscribed: false }),
  ),
  getOwnComplaint: spyOn(api, 'getOwnComplaint').mockImplementation(() => answer(resolvedPage)),
  // Nobody follows a rejected complaint, until a story says so.
  getFollowedComplaint: spyOn(api, 'getFollowedComplaint').mockImplementation(missing),
  reopen: spyOn(api, 'reopen').mockImplementation(() =>
    Promise.reject(new ApiError(502, 'UPSTREAM_UNAVAILABLE')),
  ),
  setSubscribed: spyOn(api, 'setSubscribed').mockImplementation(() => answer(undefined)),
});
let fake: ReturnType<typeof fakeApi>;
let finish: PromiseWithResolvers<PublicComplaint>;

const meta: Meta<typeof Site> = {
  title: 'Citizen/Complaint wiring',
  component: Site,
  args: { path: '/map' },
  beforeEach: ({ globals }) => {
    t = texts(globals);
    fake = fakeApi();
    reopenDrafts.clear();
  },
};
export default meta;
type Story = StoryObj<typeof meta>;
const main = () => within(screen.getByRole('main'));

/** stage1-complaints AC-58 AC-59 HIS-04: pages of the history, and evidence only when asked for. */
export const HistoryOfObject: Story = {
  play: async () => {
    const evidence = await screen.findByRole('button', { name: t('complaint.showEvidence') });
    await expect(fake.objectHistory.mock.calls[0]?.slice(0, 2)).toEqual(['house', null]);
    await userEvent.click(main().getByRole('button', { name: t('complaint.more') }));
    await expect(await screen.findByRole('list', { name: t('complaint.active') })).toBeVisible();
    await expect(fake.objectHistory.mock.lastCall?.slice(0, 2)).toEqual(['house', 'next']);
    await expect(fake.getComplaint).not.toHaveBeenCalled();
    await userEvent.click(evidence);
    await expect(await screen.findByRole('list', { name: t('complaint.evidence') })).toBeVisible();
    await expect(fake.getComplaint.mock.calls[0]?.[0]).toBe('closed');
  },
};
/** AC-59: only those about this object. */
export const OwnOfObject: Story = {
  play: async () => {
    await userEvent.click(await screen.findByRole('tab', { name: t('complaint.mine') }));
    const name = t('complaint.pageNumber', { number: ownItem.number });
    await expect(await screen.findByRole('link', { name })).toBeVisible();
    await expect(fake.ownComplaints.mock.calls[0]?.slice(0, 2)).toEqual(['house', null]);
  },
};
export const OwnOfGuest: Story = {
  play: async () => {
    await userEvent.click(await screen.findByRole('tab', { name: t('complaint.mine') }));
    await expect(await screen.findByText(t('complaint.mineGuest'))).toBeVisible();
    await expect(fake.ownComplaints).not.toHaveBeenCalled();
  },
  beforeEach: () => {
    fake.getMe.mockImplementation(() => answer(null));
  },
};

/** AC-71 CMP-06 */
export const PublicPage: Story = {
  args: { path: '/complaints/open' },
  play: async () => {
    const join = await screen.findByRole('button', { name: t('complaint.join') });
    await expect(fake.getComplaint.mock.calls[0]?.[0]).toBe('open');
    await expect(fake.getSubscription.mock.calls[0]?.[0]).toBe('open');
    await userEvent.click(join);
    await expect(fake.setSubscribed).toHaveBeenCalledWith('open', true);
    await waitFor(() => expect(join).toHaveAccessibleName(t('complaint.leave')));
  },
};
export const PublicPageOfGuest: Story = {
  args: { path: '/complaints/open' },
  play: async () => {
    await expect(await screen.findByRole('link', { name: t('complaint.joinGuest') })).toBeVisible();
    await expect(fake.getSubscription).not.toHaveBeenCalled();
  },
  beforeEach: () => {
    fake.getMe.mockImplementation(() => answer(null));
  },
};
export const UnknownPage: Story = {
  args: { path: '/complaints/none' },
  play: async () => {
    await expect(await screen.findByRole('alert')).toHaveTextContent(t('complaint.notFound'));
    await expect(fake.getSubscription).not.toHaveBeenCalled();
  },
  beforeEach: () => {
    fake.getComplaint.mockImplementation(() => Promise.reject(new ApiError(404, 'NOT_FOUND')));
  },
};

/** AC-NFR-05: the heading that got the focus stays while the complaint loads, also after a retry. */
export const FocusWhileLoading: Story = {
  args: { path: '/complaints/open' },
  play: async () => {
    const heading = await screen.findByRole('heading', { level: 1 });
    heading.focus();
    finish.reject(new ApiError(503, undefined));
    const retry = await screen.findByRole('button', { name: t('state.retry') });
    await expect(heading).toHaveFocus();
    await userEvent.click(retry);
    await expect(await screen.findByRole('button', { name: t('complaint.join') })).toBeVisible();
    await expect(screen.getByRole('main')).toContainElement(
      document.activeElement as HTMLElement | null,
    );
  },
  beforeEach: () => {
    finish = Promise.withResolvers();
    fake.getComplaint.mockImplementationOnce(() => finish.promise);
  },
};

const another: Me = { ...resident, id: 'petro', email: 'petro@example.test' };
const ownMark = () => screen.queryByRole('link', { name: t('complaint.own') });
/** stage1-moderation AC-53 DF-17: also one that stands on the second page of the own ones. */
export const OwnInHistory: Story = {
  beforeEach: () => {
    fake.ownComplaints.mockImplementation((_object, cursor) =>
      cursor ? page([{ ...ownItem, id: closed.id }]) : page([ownItem], 'next'),
    );
  },
  play: async () => {
    const mark = await screen.findByRole('link', { name: t('complaint.own') });
    await expect(mark).toHaveAttribute('href', `/my-complaints/${closed.id}`);
    await expect(fake.ownComplaints.mock.calls.map(([id, cursor]) => [id, cursor])).toEqual([
      ['house', null],
      ['house', 'next'],
    ]);
    await userEvent.click(main().getByRole('button', { name: t('complaint.more') }));
    await expect(await screen.findByRole('list', { name: t('complaint.active') })).toBeVisible();
    // The other one is of somebody else.
    await expect(screen.getAllByRole('link', { name: t('complaint.own') })).toHaveLength(1);
  },
};
export const HistoryForGuest: Story = {
  beforeEach: () => {
    fake.getMe.mockImplementation(() => answer(null));
  },
  play: async () => {
    await screen.findByRole('button', { name: t('complaint.showEvidence') });
    await expect(ownMark()).toBeNull();
    await expect(fake.ownComplaints).not.toHaveBeenCalled();
  },
};
/** AC-53 PRV-01: whoever uses the browser next and goes back finds nothing of the first. */
export const AnotherResident: Story = {
  beforeEach: () => {
    fake.ownComplaints.mockImplementation(() => page([{ ...ownItem, id: closed.id }]));
    fake.getComplaint.mockImplementation(missing);
    fake.getFollowedComplaint.mockImplementation(follows);
  },
  play: async () => {
    await userEvent.click(await screen.findByRole('link', { name: t('complaint.own') }));
    await userEvent.click(await screen.findByRole('button', { name: t('reopening.open') }));
    await userEvent.type(screen.getByLabelText(t('reopening.reason')), TYPED);
    site.go('/complaints/open');
    await expect(await screen.findByText(t('visibility.leaving'))).toBeVisible();

    await site.signIn(null);
    await expect(await screen.findByRole('link', { name: t('visibility.guest') })).toBeVisible();
    await expect(screen.queryByText(t('visibility.leaving'))).toBeNull();
    fake.ownComplaints.mockImplementation(() => page([]));
    fake.getOwnComplaint.mockImplementation(missing);
    fake.getFollowedComplaint.mockImplementation(missing);
    await site.signIn(another);
    await waitFor(() => expect(screen.queryByText(t('visibility.guest'))).toBeNull());
    await expect(await screen.findByRole('alert')).toHaveTextContent(t('complaint.notFound'));
    await expect(screen.queryByText(t('visibility.leaving'))).toBeNull();
    site.go(-1);
    await waitFor(() => expect(fake.getOwnComplaint).toHaveBeenCalledTimes(2));
    await expect(await screen.findByRole('alert')).toHaveTextContent(t('complaint.notFound'));
    await expect(screen.queryByRole('textbox')).toBeNull();
    await expect(screen.queryByText(TYPED)).toBeNull();
    site.go(-1);
    await screen.findByRole('button', { name: t('complaint.showEvidence') });
    await waitFor(() => expect(fake.ownComplaints).toHaveBeenCalledTimes(2));
    await expect(ownMark()).toBeNull();
  },
};
/** AC-52 AC-NFR-03 */
export const LeavingARejectedOne: Story = {
  args: { path: '/complaints/open' },
  beforeEach: () => {
    fake.getComplaint.mockImplementation(missing);
    fake.getFollowedComplaint.mockImplementation(follows);
  },
  play: async () => {
    const leave = await screen.findByRole('button', { name: t('complaint.leave') });
    fake.getFollowedComplaint.mockImplementation(missing);
    await userEvent.click(leave);
    await expect(fake.setSubscribed).toHaveBeenCalledWith('open', false);
    await expect(await screen.findByRole('alert')).toHaveTextContent(t('complaint.notFound'));
    await expect(screen.queryByText(t('visibility.leaving'))).toBeNull();
    await expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
  },
};

/** AC-52: rejected after the page had been read. Nothing of it stays, also not for a guest. */
const rejectedAfterReading = (me: Me | null, after: () => Promise<void>): Story => ({
  args: { path: '/complaints/open' },
  beforeEach: () => {
    fake.getMe.mockImplementation(() => answer(me));
    fake.getComplaint.mockImplementation(() => answer({ ...publicPage, description: TYPED }));
    fake.getFollowedComplaint.mockImplementation(follows);
  },
  play: async () => {
    await expect(await screen.findByText(TYPED)).toBeVisible();
    fake.getComplaint.mockImplementation(missing);
    site.go('/map');
    await screen.findByRole('button', { name: t('complaint.showEvidence') });
    site.go(-1);
    await after();
    await expect(screen.queryByText(TYPED)).toBeNull();
  },
});
export const RejectedForSubscriber = rejectedAfterReading(resident, async () => {
  await expect(await screen.findByText(t('visibility.leaving'))).toBeVisible();
});
export const RejectedForGuest = rejectedAfterReading(null, async () => {
  await expect(await screen.findByRole('link', { name: t('visibility.guest') })).toBeVisible();
});
/** AC-50 DF-12: neither the request nor the reading after it was answered, so nobody knows. */
export const ReopeningWithoutAnyAnswer: Story = {
  args: { path: `/my-complaints/${resolvedPage.id}` },
  play: async () => {
    await userEvent.click(await screen.findByRole('button', { name: t('reopening.open') }));
    const reason = screen.getByLabelText(t('reopening.reason'));
    await userEvent.type(reason, TYPED);
    fake.getOwnComplaint.mockImplementation(() => Promise.reject(new ApiError(503, undefined)));
    await userEvent.click(screen.getByRole('button', { name: t('report.send') }));
    await expect(await screen.findByRole('alert')).toHaveTextContent(t('reopening.unconfirmed'));
    await expect(reason).toHaveValue(TYPED);
    // The page can be read again: it is as before, so now it is known.
    fake.getOwnComplaint.mockImplementation(() => answer(resolvedPage));
    await userEvent.click(screen.getByRole('button', { name: t('report.send') }));
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(t('reopening.unavailable')),
    );
    await expect(fake.reopen.mock.calls[1]).toEqual(fake.reopen.mock.calls[0]);
  },
};

/** stage1-moderation AC-NFR-03 AC-50: the form goes with the session, and the focus stays on the page. */
export const SessionEndsAtReopening: Story = {
  args: { path: `/my-complaints/${resolvedPage.id}` },
  play: async () => {
    fake.reopen.mockImplementation(() => Promise.reject(new ApiError(401, 'UNAUTHENTICATED')));
    await userEvent.click(await screen.findByRole('button', { name: t('reopening.open') }));
    await userEvent.type(screen.getByLabelText(t('reopening.reason')), TYPED);
    screen.getByRole('button', { name: t('report.send') }).focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(t('complaint.mine')),
    );
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus());
    await expect(reopenDrafts.find(resident.id, resolvedPage.id)?.reason).toBe(TYPED);
  },
};
