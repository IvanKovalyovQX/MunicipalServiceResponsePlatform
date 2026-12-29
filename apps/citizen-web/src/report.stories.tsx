import type {
  City,
  FieldReason,
  GeoObject,
  MediaItem,
  Me,
  SubmittedComplaint,
} from '@msrp/contracts';
import { toLocale, useTranslation, type Locale } from '@msrp/i18n';
import { ApiError } from '@msrp/ui/http';
import {
  limits,
  earlier,
  lights,
  photo,
  roads,
  similar as similarComplaint,
  TYPED,
} from '@msrp/ui/complaints/story-data';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { useRef, useState, type ReactNode } from 'react';
import {
  createMemoryRouter,
  RouterProvider,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router';
import { expect, fireEvent, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import { mapPath, windowOrigin } from './map-location.ts';
import { drafts } from './report-draft.ts';
import { canReport, ReportDialog, SubmittedDialog, type ReportPort } from './report-dialog.tsx';
import { SessionContextProvider } from './session.tsx';
import { SitePage } from './site-header.tsx';
import { failsWith, resident, texts } from './story-kit.tsx';

const city: City = {
  ...{ id: 'city', name: { uk: 'Тестове місто', en: 'Test City' }, timezone: 'Europe/Kyiv' },
  ...{ bbox: [0, 0, 1, 1], tilesUrl: 'http://localhost/city.pmtiles' },
};
const house: GeoObject = {
  ...{ id: 'house', cityId: city.id, districtId: 'west', type: 'BUILDING', status: 'ACTIVE' },
  title: { uk: 'вулиця Центральна, 6', en: 'Tsentralna Street, 6' },
  detail: null,
  districtName: { uk: 'Західний район', en: 'West District' },
  ...{ bbox: [0, 0, 1, 1], point: [0, 0] },
};
const park: GeoObject = {
  ...{ ...house, id: 'park', type: 'AREA' },
  title: { uk: 'Тестовий парк', en: 'Testovyi park' },
};
const place = { cityId: city.id, districtId: 'west' };
const district = mapPath(place);
const formOf = ({ id }: GeoObject) => mapPath({ ...place, objectId: id, isReport: true });
const form = formOf(house);

const media = (id: string, change: Partial<MediaItem> = {}): MediaItem => ({
  ...{ id, kind: 'PHOTO', status: 'READY', size: 1, attached: false, preview: photo().preview },
  ...change,
});
const submitComplaint = fn<ReportPort['submitComplaint']>();
const listCategories = fn<ReportPort['listCategories']>();
const removed = fn<(id: string) => Promise<void>>();
let uploads = 0;
const SECRETS = ['signed-field-value', 'https://storage.test/upload'] as const;
const port: ReportPort = {
  createUpload: () =>
    Promise.resolve({
      id: `file-${++uploads}`,
      upload: { url: SECRETS[1], fields: { Policy: SECRETS[0] } },
      expiresAt: '2026-12-25T12:00:00Z',
    }),
  store: () => Promise.resolve(),
  completeUpload: (id) => Promise.resolve(media(id)),
  getMedia: (id) => Promise.resolve(media(id)),
  deleteMedia: (id) => removed(id),
  listCategories: () => Promise.resolve([roads, lights]),
  getLimits: () => Promise.resolve(limits),
  listMedia: () => Promise.resolve([]),
  similarComplaints: (_object, categoryId) =>
    Promise.resolve({
      items: categoryId === roads.id ? [similarComplaint] : [],
      nextCursor: null,
    }),
  setSubscribed: () => Promise.resolve(),
  submitComplaint: (...args) => submitComplaint(...args),
};

/** The map with its windows, without the map. */
function Place({ fake }: { fake: ReportPort }) {
  const { t } = useTranslation();
  const [query] = useSearchParams();
  const navigate = useNavigate();
  const { submitted } = windowOrigin(useLocation().state);
  const searchField = useRef<HTMLInputElement>(null);
  const known = query.get('object') === park.id ? park : house;
  const { data: object } = useQuery({
    ...{ queryKey: ['object', known.id], enabled: false, initialData: known },
  });
  return (
    <SitePage title={t('city.heading')}>
      <input data-helper ref={searchField} type="search" aria-label={t('search.label')} />
      {query.get('view') === 'report' && canReport(object) && (
        <ReportDialog
          place={{ ...place, isReport: true }}
          object={object}
          city={city}
          searchField={searchField}
          port={fake}
        />
      )}
      {submitted !== undefined && (
        <SubmittedDialog
          number={submitted}
          onClose={() => void navigate(district, { replace: true })}
        />
      )}
    </SitePage>
  );
}
function SignInStub({ onSignIn }: { onSignIn: () => void }) {
  const { t } = useTranslation();
  const [query] = useSearchParams();
  const navigate = useNavigate();
  return (
    <SitePage title={t('auth.signIn')}>
      <button
        data-helper
        type="button"
        onClick={() => {
          onSignIn();
          void navigate(query.get('returnTo') ?? '/', { replace: true });
        }}
      >
        {t('auth.signIn')}
      </button>
    </SitePage>
  );
}
function Session({ children }: { children: ReactNode }) {
  const { data } = useQuery<Me | null>({ queryKey: ['me'], enabled: false });
  return (
    <SessionContextProvider
      value={{ me: data ?? null, isLoading: false, saveLocale: () => undefined }}
    >
      {children}
    </SessionContextProvider>
  );
}

type Router = ReturnType<typeof createMemoryRouter>;
let router: Router;
let queryClient: QueryClient;
interface Args {
  readonly me: Me | null;
  readonly change: Partial<ReportPort>;
}
function Site({ me, change }: Args) {
  const [site] = useState(() => {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(['me'], me);
    const signIn = () => queryClient.setQueryData(['me'], resident);
    router = createMemoryRouter(
      [
        { path: '/sign-in', element: <SignInStub onSignIn={signIn} /> },
        { path: '*', element: <Place fake={{ ...port, ...change }} /> },
      ],
      { initialEntries: ['/', district, form] },
    );
    return { router, queryClient };
  });
  return (
    <QueryClientProvider client={site.queryClient}>
      <Session>
        <RouterProvider router={site.router} />
      </Session>
    </QueryClientProvider>
  );
}

let t: ReturnType<typeof texts>;
let locale: Locale;
const meta: Meta<Args> = {
  title: 'Citizen/Report',
  render: (args) => <Site {...args} />,
  args: { me: resident, change: {} },
  beforeEach: ({ globals }) => {
    uploads = 0;
    t = texts(globals);
    locale = toLocale(String(globals.locale));
    drafts.clear();
    submitComplaint.mockReset().mockResolvedValue({ id: 'new', number: 1024 });
    removed.mockReset().mockResolvedValue(undefined);
  },
};
export default meta;
type Story = StoryObj<Args>;

const dialog = () => within(screen.getByRole('dialog'));
const text = () => screen.findByRole<HTMLTextAreaElement>('textbox');
const press = async (name: string) =>
  userEvent.click(await dialog().findByRole('button', { name }));
const send = () => press(t('report.send'));
const address = () => router.state.location.pathname + router.state.location.search;
const jpeg = (name: string) => new File(['a'], name, { type: 'image/jpeg' });
const files = () => dialog().getByRole('list', { name: t('report.files') });

async function fillIn() {
  await userEvent.type(await text(), TYPED);
  await userEvent.click(dialog().getAllByRole('radio')[0]!);
  await userEvent.upload(dialog().getByLabelText(t('report.choose')), [
    jpeg('first.jpg'),
    jpeg('second.jpg'),
  ]);
  await waitFor(() =>
    expect(within(files()).getAllByText(t('report.state.ready'))).toHaveLength(2),
  );
}
async function expectKept() {
  await expect(await text()).toHaveValue(TYPED);
  await expect(within(files()).getAllByRole('listitem')).toHaveLength(2);
}
async function expectSuccess() {
  const done = await dialog().findByRole('status');
  await expect(done).toHaveTextContent(t('report.sent'));
  await expect(done).toHaveTextContent(t('report.sentNumber', { number: 1024 }));
  await expect(done).toHaveFocus();
}

export const LoadingFailed: Story = {
  args: { change: { getLimits: failsWith(502, 'UPSTREAM_UNAVAILABLE') } },
  play: async () => {
    await expect(await dialog().findByRole('alert')).toHaveTextContent(t('report.error.load'));
  },
};

/** stage1-complaints AC-60 CMP-07: sent, the number, and Back does not bring the form again. */
export const Success: Story = {
  play: async () => {
    await fillIn();
    await send();
    await expectSuccess();
    const [body, key] = submitComplaint.mock.calls[0]!;
    await expect(body).toEqual({
      ...{ objectId: house.id, categoryId: roads.id, description: TYPED },
      mediaIds: [expect.stringMatching(/^file-/), expect.stringMatching(/^file-/)],
    });
    await expect(key).toMatch(/^[0-9a-f-]{36}$/);
    await press(t('common.close'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await expect(address()).toBe(district);
    await router.navigate(-1);
    await expect(address()).not.toContain('report');
  },
};

const boxOf = (element: Element) => element.getBoundingClientRect();
async function expectInSight(...elements: (Element | null)[]) {
  for (const element of elements) {
    const { top, bottom } = boxOf(element!);
    await expect(top).toBeGreaterThanOrEqual(0);
    await expect(bottom).toBeLessThanOrEqual(innerHeight);
  }
}
/** The last text that belongs to a control is its error. */
const errorOf = (control: HTMLElement) =>
  document.getElementById(control.getAttribute('aria-describedby')!.split(' ').at(-1)!);

/** stage1-look-object AC-05: the message has the place of the form, and closing it leaves the map. */
const sentIn = (width: number, height: number): Story => ({
  parameters: { windowSize: { width, height }, window: true, forced: true },
  play: async () => {
    await fillIn();
    const before = boxOf(screen.getByRole('dialog')).toJSON() as unknown;
    await send();
    await expectSuccess();
    await expect(boxOf(screen.getByRole('dialog')).toJSON()).toEqual(before);
    await expect(dialog().getAllByRole('button')).toHaveLength(1);
    // stage1-look-complaints AC-07: the only way to them on a phone, where the header is covered.
    const link = dialog().getByRole('link', { name: t('complaint.mine') });
    await expect(boxOf(link).height).toBeGreaterThanOrEqual(44);
    await expect(boxOf(link).bottom).toBeLessThanOrEqual(
      boxOf(dialog().getByRole('button', { name: t('common.close') })).top,
    );
  },
});
/** stage1-look-complaints AC-07: nothing is asked, because the complaint has been sent. */
export const FromSentToMine: Story = {
  play: async () => {
    await fillIn();
    await send();
    await expectSuccess();
    await userEvent.click(dialog().getByRole('link', { name: t('complaint.mine') }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/my-complaints'));
    await expect(screen.queryByRole('dialog')).toBeNull();
  },
};
export const SentOnPhone = sentIn(360, 640);
export const SentOnComputer = sentIn(1280, 800);

/** stage1-look-object AC-06: mistakes, a large file, a file on its way, turning, and ways out. */
export const FilledOnPhone: Story = {
  parameters: {
    windowSize: { width: 360, height: 640 },
    window: true,
    turns: [
      [740, 360],
      [1280, 800],
      [360, 640],
    ],
    focusAt: [
      [1280, 800],
      [360, 640],
      [360, 480],
    ],
  },
  args: {
    change: {
      store: (_upload, _file, onProgress) => {
        onProgress(0.45);
        return new Promise(() => undefined);
      },
    },
  },
  play: async () => {
    const box = await text();
    await send();
    const first = dialog().getAllByRole('radio')[0]!;
    await waitFor(() => expect(first).toHaveFocus());
    await expect(errorOf(first)).toHaveTextContent(t('report.error.category'));
    await expectInSight(first, errorOf(first));
    await expect(errorOf(box)).toHaveTextContent(t('report.error.description'));
    const picker = dialog().getByLabelText(t('report.choose'));
    await expect(errorOf(picker)).toHaveTextContent(t('report.error.files'));

    await userEvent.click(first);
    await send();
    await waitFor(() => expect(box).toHaveFocus());
    await expectInSight(box, errorOf(box));
    await userEvent.type(box, '123456789 123456789 123456789 ');
    await send();
    await waitFor(() => expect(picker).toHaveFocus());
    await expectInSight(picker, errorOf(picker));

    const sized = (name: string, size: number) =>
      Object.defineProperty(jpeg(name), 'size', { value: size });
    await userEvent.upload(picker, [sized('good.jpg', 1_048_576), sized('large.jpg', 10_485_761)]);
    await expect(await dialog().findByRole('alert')).toHaveTextContent('large.jpg');
    const [card, ...others] = within(files()).getAllByRole('listitem');
    await expect(others).toHaveLength(0);
    await waitFor(() =>
      expect(card).toHaveTextContent(t('report.state.uploading', { percent: 45 })),
    );
    await expect(card).toHaveTextContent('good.jpg');
    await expect(within(card!).getByRole('button', { name: t('report.remove') })).toBeVisible();
    for (const way of [leave.close, leave.escape, leave.back]) {
      await way();
      await answer(t('report.keep'));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      await expect(box).toHaveValue('123456789 123456789 123456789 ');
      await expect(first).toBeChecked();
      await expect(within(files()).getAllByRole('listitem')).toHaveLength(1);
    }
  },
};
/** AC-06: a refused sending says so where it can be read. */
export const RefusedOnPhone: Story = {
  parameters: { windowSize: { width: 360, height: 480 } },
  play: async () => {
    submitComplaint.mockRejectedValueOnce(problem(503, 'SERVICE_UNAVAILABLE'));
    await fillIn();
    await send();
    const alert = await dialog().findByRole('alert');
    await waitFor(() => expect(alert).toHaveFocus());
    await expectInSight(alert);
    await expectKept();
  },
};

/** AC-64 CMP-09 */
export const DoubleClick: Story = {
  play: async () => {
    await fillIn();
    await userEvent.dblClick(await dialog().findByRole('button', { name: t('report.send') }));
    await expectSuccess();
    await expect(submitComplaint).toHaveBeenCalledOnce();
  },
};
/** AC-64: the answer got lost. The same key and content bring the same complaint. */
export const LostAnswer: Story = {
  play: async () => {
    submitComplaint.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await fillIn();
    await send();
    await expect(await dialog().findByRole('alert')).toHaveTextContent(
      t('report.error.serviceDown'),
    );
    await expectKept();
    await send();
    await expectSuccess();
    const [first, second] = submitComplaint.mock.calls;
    await expect(second).toEqual(first);
  },
};
/** AC-64: it was changed in between, but the first one had been saved. */
export const AlreadySent: Story = {
  play: async () => {
    const errors = [{ field: 'Idempotency-Key', reason: 'REUSED' as const }];
    submitComplaint
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockRejectedValueOnce(new ApiError(409, 'CONFLICT', { errors }));
    await fillIn();
    await send();
    await userEvent.type(await text(), ' 8');
    await send();
    const alert = dialog().getByRole('alert');
    await waitFor(() => expect(alert).toHaveTextContent(t('report.error.reused')));
    await expect(within(alert).getByRole('link', { name: t('complaint.mine') })).toHaveAttribute(
      'href',
      '/my-complaints',
    );
    const [first, second] = submitComplaint.mock.calls;
    await expect(second![1]).toBe(first![1]);
  },
};

const problem = (status: number, code: ApiError['code'], field?: string, reason?: FieldReason) =>
  new ApiError(status, code, field && reason ? { errors: [{ field, reason }] } : {});
/** AC-65 DF-05: the text of the case, everything is kept, and the next attempt succeeds. */
const refused = (error: () => Error, message: () => string): Story => ({
  play: async () => {
    submitComplaint.mockRejectedValueOnce(error());
    await fillIn();
    await send();
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveTextContent(message()));
    await expectKept();
    await send();
    await expectSuccess();
  },
});
export const ServiceDown = refused(
  () => problem(503, 'SERVICE_UNAVAILABLE'),
  () => t('report.error.serviceDown'),
);
export const ObjectGone = refused(
  () => problem(404, 'NOT_FOUND', 'objectId', 'INVALID'),
  () => t('report.error.objectGone'),
);
export const CategoryDisabled = refused(
  () => problem(422, 'CATEGORY_DISABLED'),
  () => t('report.error.categoryDisabled'),
);
export const FileGone = refused(
  () => problem(404, 'NOT_FOUND', 'mediaIds[1]', 'FILE_UNAVAILABLE'),
  () => t('report.error.fileUnavailable', { name: 'second.jpg' }),
);
/** stage1-admin-settings B-01 CMP-03: the limit was lowered while the form was open. */
let allowed = limits;
export const LimitLowered: Story = {
  args: { change: { getLimits: () => Promise.resolve(allowed) } },
  beforeEach: () => {
    allowed = limits;
  },
  play: async () => {
    submitComplaint.mockRejectedValueOnce(problem(422, 'MEDIA_LIMIT_EXCEEDED'));
    await fillIn();
    const picker = dialog().getByLabelText(t('report.choose'));
    await userEvent.upload(picker, new File(['a'], 'third.mp4', { type: 'video/mp4' }));
    await waitFor(() =>
      expect(within(files()).getAllByText(t('report.state.ready'))).toHaveLength(3),
    );
    allowed = { ...limits, maxPhotos: 1 };
    await send();
    const present = t('report.limits', { photos: 1, photoMb: 10, videos: 1, videoMb: 100 });
    await waitFor(() =>
      expect(picker).toHaveAccessibleDescription(
        `${present} ${t('report.tooMany', { name: 'second.jpg' })}`,
      ),
    );
    const [, second] = within(files()).getAllByRole('button', { name: t('report.remove') });
    await userEvent.click(second!);
    await send();
    await expectSuccess();
  },
};
/** CMP-10: until the next midnight in the city, whatever the time zone of the browser. */
export const DailyLimit = refused(
  () => {
    const now = Date.now();
    return new ApiError(429, 'DAILY_LIMIT_REACHED', { retryAfter: secondsToKyivMidnight(now) });
  },
  () => {
    const at = new Date(Date.now() + secondsToKyivMidnight(Date.now()) * 1000);
    const day = new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'uk-UA', {
      ...{ day: 'numeric', month: 'long', timeZone: city.timezone },
    }).format(at);
    const time = locale === 'en' ? `${day} at 00:00` : `${day} о 00:00`;
    return t('report.error.dailyLimit', { time });
  },
);
function secondsToKyivMidnight(now: number): number {
  const [hour, minute, second] = new Intl.DateTimeFormat('en-GB', {
    ...{ hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: city.timezone },
  })
    .format(now)
    .split(':')
    .map(Number);
  return 86_400 - (hour! * 3600 + minute! * 60 + second!);
}

const question = () => screen.findByRole('alertdialog', { name: t('report.discardTitle') });
const answer = async (name: string) =>
  userEvent.click(within(await question()).getByRole('button', { name }));
/** Only a real key makes the browser ask a window to close, so this is what the browser sends. */
const pressEscape = (role: 'dialog' | 'alertdialog') =>
  fireEvent(screen.getByRole(role), new Event('cancel', { cancelable: true }));
const leave = {
  close: () => press(t('common.close')),
  escape: () => pressEscape('dialog'),
  back: () => router.navigate(-1),
  link: () => router.navigate('/my-complaints'),
};
/** AC-66 CMP-04: every way out asks first, more than once, and keeps everything. */
export const UnsavedKept: Story = {
  play: async () => {
    await fillIn();
    for (const way of [leave.close, leave.escape, leave.back, leave.link, leave.close]) {
      await way();
      const keep = within(await question()).getByRole('button', { name: t('report.keep') });
      await expect(keep).toHaveFocus();
      if (way === leave.back) await pressEscape('alertdialog');
      else await userEvent.click(keep);
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      await expect(address()).toBe(form);
      await expectKept();
    }
    const reload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(reload);
    await expect(reload.defaultPrevented).toBe(true);
  },
};
const discarded = (way: () => Promise<unknown> | void, target: string): Story => ({
  play: async () => {
    await userEvent.type(await text(), TYPED);
    await way();
    await answer(t('report.discard'));
    await waitFor(() => expect(address()).toBe(target));
    await expect(screen.queryByRole('dialog')).toBeNull();
    await expect(drafts.find(house.id)).toBeNull();
    // AC-NFR-05
    await expect(screen.getByRole('searchbox')).toHaveFocus();
  },
});
export const DiscardedByClosing = discarded(leave.close, district);
export const DiscardedByEscape = discarded(leave.escape, district);
export const DiscardedByBack = discarded(leave.back, district);
export const DiscardedByLink = discarded(leave.link, '/my-complaints');
export const UntouchedCloses: Story = {
  play: async () => {
    // A category alone is not worth a question.
    await userEvent.click((await dialog().findAllByRole('radio'))[0]!);
    const reload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(reload);
    await expect(reload.defaultPrevented).toBe(false);
    await leave.escape();
    await waitFor(() => expect(address()).toBe(district));
    await expect(screen.queryByRole('dialog')).toBeNull();
    // AC-NFR-05
    await expect(screen.getByRole('searchbox')).toHaveFocus();
  },
};

/** AUTH-05 */
export const GuestSignsInFirst: Story = {
  args: { me: null },
  play: async () => {
    await waitFor(() => expect(router.state.location.pathname).toBe('/sign-in'));
    await userEvent.click(await screen.findByRole('button', { name: t('auth.signIn') }));
    await expect(await text()).toHaveValue('');
    await expect(address()).toBe(form);
  },
};

/** AC-67 DF-25: signing in again brings the draft back, and it was only in memory. */
export const SessionEnded: Story = {
  play: async () => {
    submitComplaint.mockRejectedValueOnce(problem(401, 'UNAUTHENTICATED'));
    await fillIn();
    await send();
    const alert = await dialog().findByRole('alert');
    await expect(alert).toHaveTextContent(t('problem.sessionEnded'));
    await expectKept();
    // stage1-look-complaints AC-NFR-01: the colour of every link.
    await expect(
      getComputedStyle(within(alert).getByRole('link', { name: t('auth.signIn') })).color,
    ).toBe('rgb(11, 92, 102)');
    await userEvent.click(within(alert).getByRole('link', { name: t('auth.signIn') }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/sign-in'));
    const outside = [
      ...[localStorage, sessionStorage].map((storage) => JSON.stringify({ ...storage })),
      JSON.stringify(router.state.location),
      window.location.href + JSON.stringify(window.history.state),
    ].join('\n');
    for (const secret of [TYPED, encodeURIComponent(TYPED), ...SECRETS]) {
      await expect(outside).not.toContain(secret);
    }
    await userEvent.click(await screen.findByRole('button', { name: t('auth.signIn') }));
    await waitFor(() => expect(address()).toBe(form));
    await expectKept();
    await send();
    await expectSuccess();
  },
};

/** AC-67: it ends before an upload, so nothing can be sent. The way to sign in is still offered. */
export const SessionEndedAtUpload: Story = {
  args: { change: { createUpload: failsWith(401, 'UNAUTHENTICATED') } },
  play: async () => {
    await userEvent.type(await text(), TYPED);
    await userEvent.upload(dialog().getByLabelText(t('report.choose')), jpeg('first.jpg'));
    const alert = await dialog().findByRole('alert');
    await expect(alert).toHaveTextContent(t('problem.sessionEnded'));
    await expect(await text()).toHaveValue(TYPED);
    await userEvent.click(within(alert).getByRole('link', { name: t('auth.signIn') }));
    await userEvent.click(await screen.findByRole('button', { name: t('auth.signIn') }));
    await waitFor(() => expect(address()).toBe(form));
    await expect(await text()).toHaveValue(TYPED);
    await expect(within(files()).getByText('first.jpg')).toBeVisible();
    await expect(dialog().queryByText(t('problem.sessionEnded'))).toBeNull();
  },
};

/** AC-67: an older failure does not hide the way to sign in. */
export const SessionEndedAfterFailure: Story = {
  args: {
    change: {
      createUpload: (...args) =>
        uploads < 2 ? port.createUpload(...args) : failsWith(401, 'UNAUTHENTICATED')(),
    },
  },
  play: async () => {
    submitComplaint.mockRejectedValueOnce(new ApiError(503, undefined));
    await fillIn();
    await send();
    const alert = await dialog().findByRole('alert');
    await expect(alert).not.toHaveTextContent(t('problem.sessionEnded'));
    await userEvent.upload(dialog().getByLabelText(t('report.choose')), jpeg('first.jpg'));
    await waitFor(() => expect(alert).toHaveTextContent(t('problem.sessionEnded')));
    await expect(within(alert).getByRole('link', { name: t('auth.signIn') })).toBeVisible();
  },
};

/** AC-68 DF-11: a removed file is gone, also from the list it was taken from. */
export const RemovedEarlierFile: Story = {
  args: {
    change: {
      listMedia: () => Promise.resolve([earlier('one', 'READY'), earlier('two', 'READY')]),
    },
  },
  play: async () => {
    const list = async () =>
      within(await dialog().findByRole('list', { name: t('report.earlier') }));
    await expect((await list()).getAllByRole('listitem')).toHaveLength(2);
    await userEvent.click((await list()).getAllByRole('button', { name: t('report.add') })[0]!);
    await expect((await list()).getAllByRole('listitem')).toHaveLength(1);
    await userEvent.click(within(files()).getByRole('button', { name: t('report.remove') }));
    await expect(removed.mock.calls).toEqual([['one']]);
    await expect((await list()).getAllByRole('listitem')).toHaveLength(1);
  },
};

/** AC-66 CMP-04: the late answer to a discarded complaint leaves the next one alone. */
export const DiscardedWhileSending: Story = {
  play: async () => {
    let answer: (value: SubmittedComplaint) => void = () => undefined;
    submitComplaint.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    await fillIn();
    await send();
    await leave.close();
    await userEvent.click(
      within(await question()).getByRole('button', { name: t('report.discard') }),
    );
    await waitFor(() => expect(address()).toBe(district));
    await router.navigate(formOf(park));
    await userEvent.type(await text(), 'park: 3 / 4');
    answer({ id: 'late', number: 7 });
    await new Promise((done) => setTimeout(done, 100));
    await expect(address()).toBe(formOf(park));
    await expect(await text()).toHaveValue('park: 3 / 4');
  },
};

/** Spec 4.10: every opened form has its own draft and key, also when Back joins two forms. */
export const AnotherObject: Story = {
  play: async () => {
    await text();
    const first = drafts.find(house.id);
    await expect(first).not.toBeNull();
    await router.navigate(formOf(park));
    const title = park.title[locale];
    await waitFor(() => expect(dialog().getByText(title)).toBeVisible());
    await expect(drafts.find(park.id)).not.toBeNull();
    await expect(drafts.find(park.id)?.key).not.toBe(first?.key);
    await expect(first?.hasEnded()).toBe(true);
  },
};

/** AC-65: the object is hidden while the form is open. What is typed stays. */
export const HiddenMeanwhile: Story = {
  play: async () => {
    await fillIn();
    queryClient.setQueryData(['object', house.id], { ...house, status: 'HIDDEN' });
    submitComplaint.mockRejectedValueOnce(problem(404, 'NOT_FOUND', 'objectId', 'INVALID'));
    await send();
    await expect(await dialog().findByRole('alert')).toHaveTextContent(
      t('report.error.objectGone'),
    );
    await expectKept();
  },
};

/** stage1-complaints AC-65: the city is switched off while somebody is typing. */
export const CityGoneMeanwhile: Story = {
  args: { change: { listCategories: (...args) => listCategories(...args) } },
  beforeEach: () => {
    listCategories.mockReset().mockResolvedValue([roads, lights]);
  },
  play: async () => {
    await fillIn();
    listCategories.mockRejectedValue(problem(404, 'NOT_FOUND'));
    await queryClient.invalidateQueries({ queryKey: ['categories', city.id] });
    await waitFor(() =>
      expect(queryClient.getQueryState(['categories', city.id])?.status).toBe('error'),
    );
    await expectKept();
  },
};
