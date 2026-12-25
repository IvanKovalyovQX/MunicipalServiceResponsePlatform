import type { GeoObject, PublicComplaint } from '@msrp/contracts';
import { closed, closedPage, open, ownItem, publicPage } from '@msrp/ui/complaints/story-data';
import { ApiError } from '@msrp/ui/http';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { expect, screen, spyOn, userEvent, waitFor, within } from 'storybook/test';
import { ComplaintPage } from './complaint-pages.tsx';
import { ComplaintsOfObject } from './object-complaints.tsx';
import { api, SessionProvider } from './session.tsx';
import { SitePage } from './site-header.tsx';
import { resident, texts } from './story-kit.tsx';

/** The screens together with their requests: what is asked for, by whom and how often. */
let t: ReturnType<typeof texts>;
const house: GeoObject = {
  ...{ id: 'house', cityId: 'city', districtId: 'west', type: 'BUILDING' },
  ...{ status: 'ACTIVE', title: open.object.title, detail: null },
  ...{ districtName: open.object.districtName, bbox: [0, 0, 1, 1] },
};
function Site({ path }: { path: string }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 300_000 } } }),
  );
  const place = { cityId: 'city', districtId: 'west' };
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <SessionProvider>
          <Routes>
            <Route path="/complaints/:id" element={<ComplaintPage />} />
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
