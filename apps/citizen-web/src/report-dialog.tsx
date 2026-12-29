import type {
  Category,
  City,
  CityLimits,
  GeoObject,
  SimilarComplaintPage,
  SubmitComplaint,
  SubmittedComplaint,
  UnattachedMedia,
} from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Actions, Alert, Button, Dialog, useFocusAfterWindow, LoneLink } from '@msrp/ui';
import { Loaded, toLoadable, type Loadable } from '@msrp/ui/app';
import {
  ComplaintForm,
  DiscardDialog,
  SimilarComplaints,
  storeFile,
  type FilesPort,
} from '@msrp/ui/complaints';
import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState, useSyncExternalStore, type RefObject } from 'react';
import {
  Link,
  Navigate,
  useBeforeUnload,
  useBlocker,
  useLocation,
  useNavigate,
} from 'react-router';
import { ApiError } from './api.ts';
import { keys, useMarkJoined, usePaged } from './complaint-data.ts';
import { correctedPath, mapPath, type MapLocation, type WindowOrigin } from './map-location.ts';
import { drafts, type ReportDraft } from './report-draft.ts';
import { isSignInPath, returnPathFrom, withReturnPath } from './return-path.ts';
import { api, useSession, useSessionWatch } from './session.tsx';
import { submitPatiently } from './submit-patiently.ts';

/** What the form needs from the server. */
export interface ReportPort extends FilesPort {
  readonly listCategories: (cityId: string, signal: AbortSignal) => Promise<Category[]>;
  readonly getLimits: (cityId: string, signal: AbortSignal) => Promise<CityLimits>;
  readonly listMedia: (signal: AbortSignal) => Promise<UnattachedMedia[]>;
  readonly similarComplaints: (
    objectId: string,
    categoryId: string,
    cursor: string | null,
    signal: AbortSignal,
  ) => Promise<SimilarComplaintPage>;
  readonly setSubscribed: (id: string, subscribed: boolean) => Promise<void>;
  readonly submitComplaint: (body: SubmitComplaint, key: string) => Promise<SubmittedComplaint>;
}

const server: ReportPort = {
  createUpload: (request, signal) => api.createUpload(request, signal),
  store: storeFile,
  completeUpload: (id, signal) => api.completeUpload(id, signal),
  getMedia: (id, signal) => api.getMedia(id, signal),
  deleteMedia: (id) => api.deleteMedia(id),
  listCategories: (cityId, signal) => api.listCategories(cityId, signal),
  getLimits: (cityId, signal) => api.getLimits(cityId, signal),
  listMedia: (signal) => api.listMedia(signal),
  similarComplaints: (...args) => api.similarComplaints(...args),
  setSubscribed: (id, subscribed) => api.setSubscribed(id, subscribed),
  submitComplaint: (body, key) => api.submitComplaint(body, key),
};

/** The same port, but any of its answers may show that the session has ended. */
function useWatchedPort(port: ReportPort): ReportPort {
  const watch = useSessionWatch();
  return useMemo(
    () => ({
      ...port,
      createUpload: (...args) => watch(() => port.createUpload(...args)),
      completeUpload: (...args) => watch(() => port.completeUpload(...args)),
      getMedia: (...args) => watch(() => port.getMedia(...args)),
      deleteMedia: (...args) => watch(() => port.deleteMedia(...args)),
      listMedia: (...args) => watch(() => port.listMedia(...args)),
      similarComplaints: (...args) => watch(() => port.similarComplaints(...args)),
      setSubscribed: (...args) => watch(() => port.setSubscribed(...args)),
      submitComplaint: (...args) => watch(() => port.submitComplaint(...args)),
    }),
    [port, watch],
  );
}

/**
 * Whether the form can be shown. One with something in it also stays when the object is hidden
 * meanwhile: sending then says so, and nothing typed disappears.
 */
export const canReport = ({ id, status }: GeoObject): boolean =>
  status === 'ACTIVE' || drafts.find(id)?.isTouched() === true;

export interface ReportDialogProps {
  readonly place: MapLocation;
  readonly object: GeoObject;
  readonly city: City;
  readonly searchField: RefObject<HTMLInputElement | null>;
  readonly port?: ReportPort;
}

/** The window with the form of a new complaint. A guest has to sign in first (AUTH-05). */
export function ReportDialog(props: ReportDialogProps) {
  const { place, object, city, searchField } = props;
  const port = useWatchedPort(props.port ?? server);
  const { me, isLoading } = useSession();
  const location = useLocation();
  const corrected = correctedPath(place, object);
  if (corrected) return <Navigate replace to={corrected} />;
  // The session has ended while the form was filled in: what is typed must not disappear.
  const unsent = drafts.find(object.id);
  const ownerId = me?.id ?? (unsent?.isTouched() ? unsent.ownerId : null);
  if (ownerId === null) {
    if (isLoading) return null;
    return <Navigate replace to={withReturnPath('/sign-in', returnPathFrom(location))} />;
  }
  return (
    <OpenReport
      key={`${ownerId} ${object.id}`}
      {...{ place, object, city, searchField, port, ownerId }}
    />
  );
}

type OpenReportProps = Required<ReportDialogProps> & { readonly ownerId: string };

function OpenReport(props: OpenReportProps) {
  const { place, object, city, searchField, port, ownerId } = props;
  useFocusAfterWindow(searchField);
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [draft] = useState(() => drafts.open(ownerId, object.id, city.id, port));

  const { me } = useSession();
  const blocker = useBlocker(({ nextLocation }) => {
    // The offered way to sign in again: the draft stays in memory meanwhile.
    if (me === null && isSignInPath(nextLocation.pathname)) return false;
    return draft.isTouched();
  });
  useBeforeUnload((event) => {
    if (draft.isTouched()) event.preventDefault();
  });
  const close = () => void navigate(mapPath({ ...place, objectId: null }), { replace: true });

  const categories = useQuery({
    queryKey: ['categories', city.id],
    staleTime: 0,
    queryFn: ({ signal }) => port.listCategories(city.id, signal),
  });
  const limits = useQuery(limitsOf(port, city.id));
  const rules = both(toLoadable(categories), toLoadable(limits));

  return (
    <>
      <Dialog
        beside="screen"
        title={t('report.title')}
        closeLabel={t('common.close')}
        onClose={close}
      >
        <p>{object.title[toLocale(i18n.language)]}</p>
        <Loaded value={rules} errorText={t('report.error.load')}>
          {([known, allowed]) => (
            <ReportForm
              {...{ place, object, city, port, draft }}
              categories={known}
              limits={allowed}
            />
          )}
        </Loaded>
      </Dialog>
      {blocker.state === 'blocked' && (
        <DiscardDialog
          onKeep={() => blocker.reset()}
          onDiscard={() => {
            drafts.clear();
            blocker.proceed();
          }}
        />
      )}
    </>
  );
}

const limitsOf = (port: ReportPort, cityId: string) =>
  queryOptions({
    queryKey: ['limits', cityId],
    staleTime: 0,
    queryFn: ({ signal }) => port.getLimits(cityId, signal),
  });

function both<A, B>(a: Loadable<A>, b: Loadable<B>): Loadable<readonly [A, B]> {
  if (a.status === 'error') return a;
  if (b.status === 'error') return b;
  if (a.status === 'loading' || b.status === 'loading') return { status: 'loading' };
  return { status: 'ready', data: [a.data, b.data] };
}

interface ReportFormProps extends Omit<Required<ReportDialogProps>, 'searchField'> {
  readonly draft: ReportDraft;
  readonly categories: readonly Category[];
  readonly limits: CityLimits;
}

function ReportForm(props: ReportFormProps) {
  const { place, object, city, port, draft, categories, limits } = props;
  const { t } = useTranslation();
  const { me } = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const value = useSyncExternalStore(draft.subscribe, draft.current);
  const files = useSyncExternalStore(draft.files.subscribe, draft.files.current);

  const residentId = me?.id ?? '';
  const earlierKey = keys.earlier(residentId);
  const earlier = useQuery({
    queryKey: earlierKey,
    enabled: me !== null,
    staleTime: 0,
    queryFn: ({ signal }) => port.listMedia(signal),
  });
  const used = new Set(files.map(({ id }) => id));
  const unused = toLoadable(earlier);
  /** It is deleted on the server, so it must not be offered again. */
  const forget = (id: string) =>
    queryClient.setQueryData<UnattachedMedia[]>(earlierKey, (items) =>
      items?.filter((item) => item.id !== id),
    );

  const send = async (mediaIds: string[]) => {
    const { categoryId, description } = value;
    const body = { objectId: object.id, categoryId, description, mediaIds };
    try {
      const { number } = await submitPatiently(
        () => port.submitComplaint(body, draft.key),
        () => !draft.hasEnded(),
      );
      void queryClient.invalidateQueries({ queryKey: ['complaints'] });
      // Discarded while it was being sent: the resident may be writing another one.
      if (draft.hasEnded()) return;
      drafts.clear();
      const state: WindowOrigin = { submitted: number };
      await navigate(mapPath({ ...place, objectId: object.id, isReport: false }), {
        ...{ replace: true, state },
      });
    } catch (error) {
      const code = error instanceof ApiError ? error.code : undefined;
      if (code === 'CATEGORY_DISABLED') {
        void queryClient.invalidateQueries({ queryKey: ['categories', city.id] });
      }
      throw error;
    }
  };

  return (
    <ComplaintForm
      {...{ categories, limits, value, files }}
      onReadLimits={() => queryClient.fetchQuery(limitsOf(port, city.id))}
      cityId={city.id}
      timeZone={city.timezone}
      onChange={(change) => draft.change(change)}
      onAddFiles={(added) => draft.files.add(added)}
      onRemoveFile={(key) => {
        const id = files.find((file) => file.key === key)?.id;
        draft.files.remove(key);
        if (id) forget(id);
      }}
      onRetryFile={(key) => draft.files.retry(key)}
      earlier={
        me && unused.status === 'ready'
          ? {
              status: 'ready',
              data: unused.data.filter(({ id }) => !used.has(id) && !draft.files.isDeleted(id)),
            }
          : me
            ? unused
            : { status: 'ready', data: [] }
      }
      onAddEarlier={(item) => draft.files.addEarlier(item)}
      onRemoveEarlier={async ({ id }) => {
        await port.deleteMedia(id).catch((error: unknown) => {
          // Already gone, which is what was asked for.
          if (!(error instanceof ApiError && error.status === 404)) throw error;
        });
        draft.files.noteDeleted(id);
        forget(id);
      }}
      similar={
        me &&
        value.categoryId && (
          <Similar
            key={value.categoryId}
            {...{ port, residentId }}
            objectId={object.id}
            categoryId={value.categoryId}
          />
        )
      }
      isSignedOut={me === null}
      signIn={
        <Link to={withReturnPath('/sign-in', returnPathFrom(location))}>{t('auth.signIn')}</Link>
      }
      mine={<Link to="/my-complaints">{t('complaint.mine')}</Link>}
      onSubmit={send}
    />
  );
}

interface SimilarProps {
  readonly port: ReportPort;
  readonly residentId: string;
  readonly objectId: string;
  readonly categoryId: string;
}
function Similar({ port, residentId, objectId, categoryId }: SimilarProps) {
  const queryKey = keys.similar(residentId, objectId, categoryId);
  const markJoined = useMarkJoined(queryKey);
  const similar = usePaged({
    queryKey,
    read: (cursor, signal) => port.similarComplaints(objectId, categoryId, cursor, signal),
  });
  return (
    <SimilarComplaints
      value={similar}
      onChange={async ({ id }, subscribed) => {
        await port.setSubscribed(id, subscribed);
        markJoined(id, subscribed);
      }}
    />
  );
}

/** After sending: what happens next and the number (CMP-07). */
export function SubmittedDialog({ number, onClose }: { number: number; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Dialog beside="screen" title={t('complaint.page')} onClose={onClose}>
      <Alert kind="success" takeFocus>
        <span>{t('report.sent')}</span>
        <strong>{t('report.sentNumber', { number })}</strong>
      </Alert>
      <LoneLink>
        <Link to="/my-complaints">{t('complaint.mine')}</Link>
      </LoneLink>
      <Actions>
        <Button onClick={onClose}>{t('common.close')}</Button>
      </Actions>
    </Dialog>
  );
}
