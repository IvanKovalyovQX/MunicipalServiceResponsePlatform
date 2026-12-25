import type { StaffComplaint, StaffMe } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState, type ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { expect, screen, mocked, spyOn, waitFor, within } from 'storybook/test';
import { ModerationPage, UnroutedPage } from './complaints-pages.tsx';
import { controller, executor, platformAdmin, portalAdmin, texts } from './story-kit.tsx';
import { EMPTY } from './complaints/action-form.ts';
import { useWork, WorkProvider } from './work.tsx';

/** Somebody left a form here and their session ended. */
function LeftBehind({ children }: { children: ReactNode }) {
  const { update, hasWork } = useWork();
  useEffect(() => {
    const value = { ...EMPTY, comment: '1' };
    update('somebody', (work) => ({
      ...work,
      complaints: {
        a: { card: {} as StaffComplaint, open: 'release', forms: { release: { value } } },
      },
    }));
  }, []);
  return <div data-kept={hasWork}>{children}</div>;
}

/** The routes themselves, with the check of the role that stands before a page. */
function RoutesOnly({ path = '/complaints/unrouted' }: { path?: string }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <WorkProvider>
          <LeftBehind>
            <Routes>
              <Route path="/complaints/unrouted" element={<UnroutedPage />} />
              <Route path="/moderation" element={<ModerationPage />} />
            </Routes>
          </LeftBehind>
        </WorkProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}
const meta: Meta<typeof RoutesOnly> = { title: 'Portal/Complaint routes', component: RoutesOnly };
export default meta;
type Story = StoryObj<typeof RoutesOnly>;

const requested: string[] = [];
let release: () => void;
const signedInAs = (me: StaffMe) => () => {
  requested.length = 0;
  spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input, location.href);
    requested.push(pathname);
    const body = pathname.endsWith('/staff/me')
      ? me
      : { items: [], nextCursor: null, unitsUnavailable: false };
    return Promise.resolve(Response.json(body));
  });
};
const lists = () => requested.filter((path) => path.endsWith('/staff/complaints'));

/** stage1-queue AC-48 ROLE-02: the address was typed by hand. */
export const UnroutedAsExecutor: Story = {
  beforeEach: signedInAs(executor),
  play: async ({ globals }) => {
    const t = texts(globals);
    await expect(await screen.findByText(t('portal.noAccess.text'))).toBeVisible();
    await expect(screen.queryByRole('heading', { name: t('queue.unrouted') })).toBeNull();
    await expect(lists()).toEqual([]);
  },
};
const mayOpen = (me: StaffMe): Story => ({
  beforeEach: signedInAs(me),
  play: async ({ globals }) => {
    const t = texts(globals);
    // The page that waits for the person has a "main" of its own.
    await screen.findByRole('heading', { name: t('queue.unrouted') });
    const main = within(screen.getByRole('main'));
    await waitFor(() => expect(main.getByRole('status')).toHaveTextContent(t('queue.empty')));
    await expect(lists()).toHaveLength(1);
  },
});
/** AC-48: everybody else may open it. */
export const UnroutedAsController = mayOpen(controller);
export const UnroutedAsPortalAdmin = mayOpen(portalAdmin);
export const UnroutedAsPlatformAdmin = mayOpen(platformAdmin);

/** AC-61: once another person has signed in, the page no longer warns about work that is not theirs. */
export const WorkOfAnotherPersonEnds: Story = {
  beforeEach: () => {
    signedInAs(controller)();
    const answer = Promise.withResolvers<undefined>();
    release = () => answer.resolve(undefined);
    const now = mocked(globalThis.fetch).getMockImplementation();
    mocked(globalThis.fetch).mockImplementation(async (...request) => {
      await answer.promise;
      return (await now?.(...request)) ?? Response.error();
    });
  },
  play: async ({ globals }) => {
    await waitFor(() => expect(document.querySelector('[data-kept=true]')).not.toBeNull());
    release();
    await screen.findByRole('heading', { name: texts(globals)('queue.unrouted') });
    await waitFor(() => expect(document.querySelector('[data-kept=false]')).not.toBeNull());
  },
};

const asked = () => requested.filter((path) => path.endsWith('/staff/moderation'));
const mayNotModerate = (me: StaffMe): Story => ({
  args: { path: '/moderation' },
  beforeEach: signedInAs(me),
  play: async ({ globals }) => {
    const t = texts(globals);
    await expect(await screen.findByText(t('portal.noAccess.text'))).toBeVisible();
    await expect(screen.queryByRole('link', { name: t('queue.label.moderation') })).toBeNull();
    await expect(asked()).toEqual([]);
  },
});
/** stage1-moderation AC-43 DF-1: only the portal admin decides. */
export const ModerationAsExecutor = mayNotModerate(executor);
export const ModerationAsController = mayNotModerate(controller);
export const ModerationAsPlatformAdmin = mayNotModerate(platformAdmin);
export const ModerationAsPortalAdmin: Story = {
  args: { path: '/moderation' },
  beforeEach: signedInAs(portalAdmin),
  play: async ({ globals }) => {
    const t = texts(globals);
    await screen.findByRole('heading', { name: t('queue.label.moderation') });
    await waitFor(() => expect(screen.getByText(t('moderation.empty'))).toBeVisible());
    await expect(asked()).toHaveLength(1);
  },
};
