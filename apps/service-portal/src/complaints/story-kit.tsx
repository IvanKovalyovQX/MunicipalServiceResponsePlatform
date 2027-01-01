import type {
  City,
  GeoObject,
  MediaItem,
  StaffComplaint,
  StaffComplaintFile,
  StaffComplaintItem,
  StaffFilterUnit,
  StaffMe,
  UnattachedMedia,
} from '@msrp/contracts';
import {
  closedCategory,
  lights,
  limits,
  open,
  photo,
  roads,
  small,
  TYPED,
} from '@msrp/ui/complaints/story-data';
import { formatDay, formatTime, type ShownFile } from '@msrp/ui/complaints';
import { ApiError } from '@msrp/ui/http';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useLayoutEffect, useState } from 'react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router';
import { expect, fn, screen, userEvent, within } from 'storybook/test';
import { asAdmin, cityA, cityB, executor, texts, unitsA } from '../story-kit.tsx';
import { WaitingList } from '../moderation/waiting-list.tsx';
import { WorkProvider } from '../work.tsx';
import type { FormAction } from './action-form.ts';
import { ComplaintCard } from './complaint-card.tsx';
import { ComplaintList } from './complaint-list.tsx';
import type { ComplaintsPort } from './port.ts';

/** Test data, a server in memory and helpers. For stories only. */
export const ID = '00000000-0000-4000-8000-000000000001';
const roadsWest = { id: 'west-road', name: unitsA.find(({ id }) => id === 'west-road')?.name };
export const electricalWest = {
  id: 'west-electrical',
  name: unitsA.find(({ id }) => id === 'west-electrical')?.name,
};
const district = (id: string, uk: string, en: string) => ({
  ...{ id, cityId: cityA.id, name: { uk, en } },
  ...{ bbox: [0, 0, 1, 1] as City['bbox'], tilesUrl: 'http://localhost/a.pmtiles' },
});
export const west = district('west', 'Західний район', 'West District');
export const east = district('east', 'Східний район', 'East District');

/** A ready file, as staff see it. */
export const staffFile = (
  id: string,
  over: Partial<StaffComplaintFile> = {},
  shown: Omit<ShownFile, 'status' | 'reason'> = photo(),
): StaffComplaintFile => ({ ...{ ...shown, id, status: 'READY', isHidden: false }, ...over });

export const waiting: StaffComplaint = {
  ...{ id: ID, number: 1024, version: 1, status: 'OPEN', isPriority: false },
  ...{ category: { id: roads.id, name: roads.name }, object: open.object, districtId: west.id },
  ...{ unit: { ...roadsWest, active: true }, assigned: 'NONE' },
  // Half past midnight in Kyiv on the next day.
  ...{ createdAt: '2026-12-20T22:30:00Z', dueAt: '2027-01-03T22:30:00Z', timeZone: 'Europe/Kyiv' },
  ...{ cityId: cityA.id, objectId: 'house', moderationStatus: 'PENDING', description: TYPED },
  ...{ subscriberCount: 3, evidence: [], actions: ['take', 'transfer', 'reject'] },
  files: [staffFile('photo-1')],
  ...{ moderationVersion: 0, canModerate: false, earlierEvidence: [] },
  log: [{ at: '2026-12-20T22:30:00Z', action: 'submit', actor: 'RESIDENT', toStatus: 'OPEN' }],
  ...{ filesUnavailable: false, namesUnavailable: false, unitsUnavailable: false },
};
const taken: StaffComplaint['log'][number] = {
  at: '2026-12-21T08:00:00Z',
  action: 'take',
  actor: 'STAFF',
  name: executor.name,
  fromStatus: 'OPEN',
  toStatus: 'IN_PROGRESS',
};
export const mine: StaffComplaint = {
  ...waiting,
  ...{ version: 2, status: 'IN_PROGRESS', assigned: 'ME' },
  assignee: { isMe: true, name: executor.name },
  actions: ['release', 'transfer', 'reject', 'close'],
  log: [...waiting.log, taken],
};
export const theirs: StaffComplaint = {
  ...{ ...mine, assigned: 'OTHER', assignee: { isMe: false, name: 'Petro Koval' }, actions: [] },
};
export const unrouted: StaffComplaint = {
  ...{ ...waiting, unit: null, actions: ['transfer', 'reject'] },
};
export const entry = (over: Partial<StaffComplaintItem> = {}): StaffComplaintItem => {
  const { id, number, version, status, isPriority, category, object, districtId, unit } = waiting;
  const { assigned, createdAt, dueAt, timeZone, cityId } = waiting;
  return {
    ...{ id, number, version, status, isPriority, category, object, districtId, unit },
    ...{ assigned, createdAt, dueAt, timeZone, cityId, ...over },
  };
};
export const entries = (count: number, first = 0) =>
  Array.from({ length: count }, (_, index) =>
    entry({
      id: `00000000-0000-4000-8000-${String(first + index).padStart(12, '0')}`,
      number: 1000 + first + index,
      isPriority: first + index === 0,
    }),
  );

/** When the stories of the lists begin, so that no deadline passes while the project is worked on. */
export const NOW = Date.parse('2026-12-30T12:00:00Z');
/**
 * The clock goes on from there: one that stands still would also stop everything that waits. Not a
 * spy: Storybook writes down each call of a spy together with its time, which would never end.
 */
export function setClock() {
  const real = Date.now;
  const start = real();
  let shift = 0;
  Date.now = () => NOW + shift + real() - start;
  return {
    restore: () => {
      Date.now = real;
    },
    pass: (ms: number) => {
      shift += ms;
    },
  };
}

export const never = () => new Promise<never>(() => undefined);
export const refuse = (...args: ConstructorParameters<typeof ApiError>) =>
  Promise.reject<never>(new ApiError(...args));
export const lost = () => Promise.reject<never>(new TypeError('Failed to fetch'));
export const media = (id: string, over: Partial<UnattachedMedia> = {}): UnattachedMedia => ({
  ...{ id, cityId: cityA.id, kind: 'PHOTO', status: 'READY', size: 1000, attached: false },
  ...{ preview: { url: small, expiresAt: '' }, expiresAt: '2026-12-25T22:15:00Z', ...over },
});
const answer = <T,>(value: T) => Promise.resolve(value);

/** A server with one complaint, which each story changes as it needs. */
export function fakeServer(card: StaffComplaint | null = mine) {
  const state = { card };
  const items: StaffFilterUnit[] = unitsA.map((unit) => ({
    ...{ ...unit, active: unit.districtId === 'west' },
  }));
  let count = 0;
  const kinds = new Map<string, MediaItem['kind']>();
  const item = (id: string, status: MediaItem['status']): MediaItem => {
    const { preview, ...rest } = media(id, { status, kind: kinds.get(id) ?? 'PHOTO' });
    return { ...rest, ...(status === 'READY' && { preview }) };
  };
  const port = {
    listCities: fn<ComplaintsPort['listCities']>(() => answer([cityA, cityB])),
    listAllCities: fn<ComplaintsPort['listAllCities']>(() => answer([cityA, cityB].map(asAdmin))),
    listDistricts: fn<ComplaintsPort['listDistricts']>(() => answer([west, east])),
    listCategories: fn<ComplaintsPort['listCategories']>(() =>
      answer([roads, lights, closedCategory]),
    ),
    listRejectionReasons: fn<ComplaintsPort['listRejectionReasons']>(() =>
      answer([
        { code: 'SPAM', name: { uk: 'Спам', en: 'Spam' } },
        { code: 'DUPLICATE', name: { uk: 'Повтор', en: 'Duplicate' } },
      ]),
    ),
    getLimits: fn<ComplaintsPort['getLimits']>(() => answer(limits)),
    getObject: fn<ComplaintsPort['getObject']>((id) =>
      answer({
        ...{ id, cityId: cityA.id, districtId: west.id, districtName: west.name },
        ...{ type: 'BUILDING', status: 'ACTIVE', title: open.object.title, detail: null },
        bbox: [0, 0, 1, 1],
      } satisfies GeoObject),
    ),
    listComplaints: fn<ComplaintsPort['listComplaints']>(() =>
      answer({ items: [entry()], nextCursor: null, unitsUnavailable: false }),
    ),
    listComplaintUnits: fn<ComplaintsPort['listComplaintUnits']>(() =>
      answer({
        items,
        categories: [roads, lights, closedCategory].map(({ id, name, enabled }) => ({
          ...{ id, name, enabled },
        })),
        districts: [west, east].map(({ id, name }) => ({ id, name })),
      }),
    ),
    getComplaint: fn<ComplaintsPort['getComplaint']>(() =>
      state.card ? answer(state.card) : refuse(404, 'NOT_FOUND'),
    ),
    act: fn<ComplaintsPort['act']>((id) =>
      answer({ id, status: state.card?.status ?? 'OPEN', version: state.card?.version ?? 1 }),
    ),
    listModeration: fn<ComplaintsPort['listModeration']>(() =>
      answer({ items: [], nextCursor: null }),
    ),
    moderate: fn<ComplaintsPort['moderate']>((id, { moderationVersion }) =>
      answer({ id, moderationVersion: moderationVersion + 1 }),
    ),
    listMedia: fn<ComplaintsPort['listMedia']>(() => answer([])),
    createUpload: fn<ComplaintsPort['createUpload']>(({ kind }) => {
      const id = `file-${++count}`;
      kinds.set(id, kind);
      return answer({ id, upload: { url: 'http://localhost', fields: {} }, expiresAt: '' });
    }),
    store: fn<ComplaintsPort['store']>(() => answer(undefined)),
    completeUpload: fn<ComplaintsPort['completeUpload']>((id) => answer(item(id, 'READY'))),
    getMedia: fn<ComplaintsPort['getMedia']>((id) => answer(item(id, 'READY'))),
    deleteMedia: fn<ComplaintsPort['deleteMedia']>(() => answer(undefined)),
    giveUpMs: undefined as number | undefined,
    item,
  };
  return { state, port };
}
export type FakeServer = ReturnType<typeof fakeServer>;

/** Where the pages are, for stories that move between them. */
export const address = { current: '', back: (): void => undefined };
const Address = () => {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  useLayoutEffect(() => {
    address.current = pathname + search;
    // As the button of the browser: one step in the history.
    address.back = () => void navigate(-1);
  });
  return null;
};
/** Stands for the map, which needs its own files. It says which object it shows. */
const MapStandIn = ({ objectId, labels }: { objectId: string | null; labels: { map: string } }) => (
  <div role="img" aria-label={labels.map} data-object={objectId} />
);

/** Set by a story: who is signed in now. */
export const session: { signIn: (me: StaffMe | null) => void } = { signIn: () => undefined };

export interface PagesProps {
  readonly server: FakeServer;
  readonly me?: StaffMe;
  readonly path?: string;
}
/** The pages as the portal shows them, on a server in memory. */
export function Pages({ server, me: first = executor, path = `/complaints/${ID}` }: PagesProps) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  );
  const [me, setMe] = useState<StaffMe | null>(first);
  useLayoutEffect(() => {
    session.signIn = (next) => {
      client.removeQueries({ queryKey: ['staff'] });
      setMe(next);
    };
  });
  const { port } = server;
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Address />
        <WorkProvider>
          {me && (
            <Routes>
              <Route path="/complaints" element={<ComplaintList {...{ me, port }} />} />
              <Route
                path="/complaints/unrouted"
                element={<ComplaintList isUnrouted {...{ me, port }} />}
              />
              <Route path="/moderation" element={<WaitingList {...{ me, port }} />} />
              <Route
                path="/complaints/:id"
                element={<ComplaintCard {...{ me, port }} id={ID} map={MapStandIn} />}
              />
            </Routes>
          )}
        </WorkProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

let t: ReturnType<typeof texts>;
export const setLanguage = (globals: Record<string, unknown>) => (t = texts(globals));
export const text = (...args: Parameters<ReturnType<typeof texts>>) => t(...args);
/** A day of the city as the pages write it. */
export const day = (time: string) =>
  formatDay(time, 'Europe/Kyiv', document.documentElement.lang === 'en' ? 'en' : 'uk');
export const moment = (time: string) =>
  formatTime(time, 'Europe/Kyiv', document.documentElement.lang === 'en' ? 'en' : 'uk');
export const page = () => within(screen.getByRole('main'));
/** A list with a message and no entries: no column headers and no words about the order. */
export const expectNoList = async () => {
  await expect(page().queryByRole('table')).toBeNull();
  await expect(page().queryByRole('columnheader')).toBeNull();
  await expect(page().queryByText(t('list.priorityFirst'))).toBeNull();
  await expect(page().queryByText(t('list.oldestFirst'))).toBeNull();
};
/** The entries of a table, without its headers. */
export const rows = (table: HTMLElement) => within(table).getAllByRole('row').slice(1);
export const button = (name: string) => page().findByRole('button', { name });
export const press = async (name: string) => userEvent.click(await button(name));
export const labelOf = (action: FormAction | 'route' | 'take') => t(`queue.action.${action}`);
export const form = (action: FormAction | 'route') =>
  within(screen.getByRole('form', { name: labelOf(action) }));
/** The button that opens a form has the same name as the one inside that sends it. */
export const openForm = async (action: FormAction | 'route') => {
  await press(labelOf(action));
  return form(action);
};
export const sendForm = (action: FormAction | 'route') =>
  userEvent.click(form(action).getByRole('button', { name: labelOf(action) }));
export const comment = (action: FormAction | 'route') =>
  form(action).getByLabelText(new RegExp(`^${t('queue.form.comment')}( \\(.*\\))?$`));
