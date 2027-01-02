import type { BoundaryDraft, LocalizedText } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import type { BoundaryMapProps } from '@msrp/map';
import { Alert, LoneLink, NoticePlace } from '@msrp/ui';
import { Loaded, problemText, toLoadable } from '@msrp/ui/app';
import { formatTime } from '@msrp/ui/dates';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, useSyncExternalStore, type ComponentType } from 'react';
import { Link } from 'react-router';
import type { AdminApi } from './api.ts';
import { LazyMap } from './boundary-map.tsx';
import { hasNoMap, type DiscardResult } from './boundary.ts';
import { askedFollowOf, type AskedFollow, type WantedFollow } from './boundary-follow.ts';
import { askedOf, usePublication, type Asked, type PublishResult } from './boundary-publication.ts';
import {
  discardSaved,
  followOsm,
  publishDraft,
  type Failed,
  type FollowResult,
} from './boundary-tasks.ts';
import type { BoundaryWorks } from './boundary-work.ts';
import { BoundaryWorkspace } from './boundary-workspace.tsx';
import { goToHeading } from './go-to-heading.ts';
import { ALL_CITIES } from './city-lists.ts';
import { hasStatus, UnknownCity } from './city-page.tsx';
import { PanelPage, type PersonActions } from './panel-page.tsx';
import { FollowDialog } from './screens/boundary-following.tsx';
import { PublicationState, PublishBordersDialog } from './screens/boundary-publishing.tsx';
import { ConfirmDialog } from './screens/confirm-dialog.tsx';
import { ADMIN, boundaryWorks } from './session.ts';
import { useFocusBack } from './use-focus-back.ts';

/** What the page needs from the server. Stories give their own. */
export type BoundaryApi = Pick<
  AdminApi,
  | 'listAdminCities'
  | 'getBoundaryDraft'
  | 'getBoundaryChanges'
  | 'saveBoundaryDraft'
  | 'discardBoundaryDraft'
  | 'getBoundaryPublication'
  | 'publishBoundaryDraft'
  | 'followOpenStreetMap'
>;
export interface BoundaryPageProps {
  readonly person: PersonActions;
  /** From the address. */
  readonly cityId: string;
  readonly api: BoundaryApi;
  readonly map?: ComponentType<BoundaryMapProps>;
  /** The unsaved work of this person, of every city. */
  readonly works?: BoundaryWorks;
  /** How often the state is read while borders are published. Stories do not wait so long. */
  readonly everyMs?: number;
}

const KIND = { done: 'success', gone: 'info', changed: 'error', noAnswer: 'error' } as const;
interface Said {
  readonly kind: 'success' | 'info' | 'error';
  readonly text:
    | `discard.${DiscardResult | 'noAnswer'}`
    | `publish.${Extract<PublishResult, string>}`
    | 'edit.saved'
    | 'edit.samePublished'
    | { readonly follow: Extract<FollowResult, string>; readonly name: LocalizedText }
    | Failed;
}

/** ADM-02, ADM-03, ADM-11: the borders of the districts of a city, and the draft of them. */
export function BoundaryPage(props: BoundaryPageProps) {
  const { person, cityId, api, map = LazyMap, works = boundaryWorks, everyMs = 5_000 } = props;
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const cities = useQuery({
    queryKey: ALL_CITIES,
    queryFn: ({ signal }) => api.listAdminCities(signal),
  });
  const city = cities.data?.find(({ id }) => id === cityId.toLowerCase());
  const isUnknown = cities.data !== undefined && !city;
  const queryClient = useQueryClient();
  const queryKey = [ADMIN, 'boundary-draft', cityId];
  const draft = useQuery({
    ...{ queryKey, enabled: !isUnknown },
    // Read when the page opens, when it is asked to, and at no other time: what stands in an open
    // dialog must stay what was seen.
    ...{ gcTime: 0, staleTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false },
    queryFn: ({ signal }) => api.getBoundaryDraft(cityId, signal),
  });
  /** A reading that was given up. */
  const [late, setLate] = useState<unknown>();
  const readDraft = () => {
    setLate(undefined);
    return draft.refetch();
  };
  const publication = usePublication({
    ...{ api, cityId, everyMs, readDraft, isWanted: !isUnknown },
  });
  const failure = draft.error ?? late ?? (city ? undefined : cities.error);
  // While it is read again the page says that, also after an answer that it had before.
  const error = draft.isFetching && draft.error ? undefined : failure;
  const shown = toLoadable({
    // An old answer is not shown after a failed reading: nobody knows whether it is still true.
    data: !failure && city ? draft.data : undefined,
    error,
    refetch: () => Promise.all([readDraft(), ...(city ? [] : [cities.refetch()])]),
  });
  /** The answer that the open dialog is about. */
  const [asking, setAsking] = useState<BoundaryDraft>();
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState<{ id: number; said?: Said }>({ id: 0 });
  const say = (said?: Said) => setNotice(({ id }) => ({ id: id + 1, ...(said && { said }) }));
  const sayNoMore = () => setNotice((last) => (last.said ? { id: last.id + 1 } : last));
  const isUnsaved = useSyncExternalStore(works.subscribe, () =>
    works.unsaved().some((it) => it.cityId === cityId.toLowerCase()),
  );
  useFocusBack(asking && { label: t('admin.boundary.discard.action') });
  /** What the open dialog is about, and whether the person who opened it is still signed in. */
  const [publishing, setPublishing] = useState<Asked & { readonly isOwn: () => boolean }>();
  const isAskedByOwn = useSyncExternalStore(works.subscribe, () => publishing?.isOwn() ?? false);
  // For good: the tick and the numbers of one person are not for the next one.
  if (publishing && !isAskedByOwn) setPublishing(undefined);
  useFocusBack(publishing && { label: t('admin.boundary.publish.action') });

  /** The same for the window that gives a district back to OpenStreetMap. */
  const [following, setFollowing] = useState<AskedFollow & { readonly isOwn: () => boolean }>();
  const isFollowedByOwn = useSyncExternalStore(works.subscribe, () => following?.isOwn() ?? false);
  if (following && !isFollowedByOwn) setFollowing(undefined);
  useFocusBack(following && { id: following.districtId, label: t('admin.boundary.follow.action') });

  const hasAsked = useRef(false);
  const reread = () => {
    hasAsked.current = true;
    publication.again();
    return readDraft();
  };
  const keepAnswer = (answer: BoundaryDraft) => {
    // Only while it is open: otherwise it would not be read when the page opens again.
    if (queryClient.getQueryState(queryKey)) queryClient.setQueryData(queryKey, answer);
  };
  const stopReading = (isFailure: boolean) => {
    void queryClient.cancelQueries({ queryKey });
    if (isFailure) setLate(new DOMException('No answer in time', 'TimeoutError'));
  };
  const isOpen = useRef(false);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);
  const tellDiscarded = (result: DiscardResult | 'noAnswer' | Failed) =>
    say(
      typeof result === 'string'
        ? { kind: KIND[result], text: `discard.${result}` }
        : { kind: 'error', text: result },
    );
  const tellNotPublished = (result: PublishResult) =>
    say({ kind: 'error', text: typeof result === 'string' ? `publish.${result}` : result });
  const publish = async (asked: NonNullable<typeof publishing>) => {
    say();
    let isRefused = false;
    await publishDraft(
      {
        ...{ api, works, isOwn: asked.isOwn },
        city: { id: asked.city.id, name: asked.city.name },
        onConfirmed: publication.keep,
        page: {
          ...{ isOpen: () => isOpen.current, reread, stopReading, onAnswer: keepAnswer },
          tell: (outcome) => {
            if (outcome.kind !== 'notPublished') return;
            isRefused = true;
            tellNotPublished(outcome.result);
          },
        },
      },
      asked.wanted,
    );
    setPublishing(undefined);
    // Something is not as it was seen, or nobody knows how it is.
    if (isRefused) void reread();
  };
  const tellFollowed = ({ result, name }: { result: FollowResult; name: LocalizedText }) =>
    say({
      kind: result === 'done' || result === 'withdrawn' ? 'success' : 'error',
      text: typeof result === 'string' ? { follow: result, name } : result,
    });
  const follow = async (wanted: WantedFollow, isOwn: () => boolean) => {
    say();
    await followOsm(
      {
        ...{ api, works, isOwn, city: { id: city!.id, name: city!.name } },
        page: {
          ...{ isOpen: () => isOpen.current, reread, stopReading, onAnswer: keepAnswer },
          tell: (outcome) => {
            if (outcome.kind !== 'followed') return;
            tellFollowed(outcome);
            // Before the city is free: what is on the page is not true any more.
            void reread();
          },
        },
      },
      wanted,
    );
    setFollowing(undefined);
  };
  /** Rejects when the dialog can show what is wrong. Otherwise it closes over a new reading. */
  const discard = async (seen: BoundaryDraft) => {
    say();
    await discardSaved(
      {
        ...{ api, works, city: { id: seen.cityId, name: city!.name } },
        page: {
          ...{ isOpen: () => isOpen.current, reread, stopReading, onAnswer: keepAnswer },
          tell: (outcome) => {
            if (outcome.kind === 'discarded') tellDiscarded(outcome.result);
          },
        },
      },
      seen,
    );
    setAsking(undefined);
  };
  const check = async () => {
    say();
    setChecking(true);
    await reread();
    setChecking(false);
  };
  useEffect(() => {
    if (!(draft.error ?? late) || !hasAsked.current) return;
    hasAsked.current = false;
    // The button that asked has gone with everything else of the answer before.
    if (document.activeElement === document.body) goToHeading();
  }, [draft.error, late]);
  const saidText = notice.said?.text;
  const savedAs =
    typeof saidText === 'string' && saidText.startsWith('edit.') ? notice.id : undefined;
  useEffect(() => {
    if (savedAs === undefined) return;
    // The button that saved is not possible any more, and the result stands at the top.
    const { activeElement } = document;
    if (activeElement === document.body || activeElement?.closest('[data-actions]')) goToHeading();
  }, [savedAs]);

  if (isUnknown || hasStatus(draft.error, 404)) return <UnknownCity person={person} />;
  const cityName = city?.name[locale];
  const isWithoutMap = city !== undefined && hasNoMap(draft.error);
  const textOf = (text: Said['text']) => {
    if (typeof text === 'string') return t(`admin.boundary.${text}`);
    if ('failure' in text) return problemText(t, text.failure);
    return t(`admin.boundary.follow.${text.follow}`, { district: text.name[locale] });
  };
  const timeOf = (time: string) => formatTime(time, city?.timezone ?? 'UTC', locale);
  return (
    <PanelPage
      title={cityName ? t('admin.boundary.title', { city: cityName }) : t('admin.name')}
      person={person}
      help="district-boundaries"
    >
      <LoneLink>
        <Link to="/">{t('admin.allCities')}</Link>
      </LoneLink>
      {isWithoutMap ? (
        <>
          <p>{t('admin.boundary.noMap')}</p>
          <LoneLink>
            <Link to={`/cities/${cityId}/map-update`}>{t('admin.mapUpdate.link')}</Link>
          </LoneLink>
        </>
      ) : (
        <>
          <NoticePlace
            notice={
              notice.said && {
                ...{ id: notice.id, kind: notice.said.kind },
                children: textOf(notice.said.text),
              }
            }
          />
          <PublicationState publication={publication.state?.publication} timeOf={timeOf} />
          {publication.failure !== undefined && !error && (
            <Alert kind="error">{problemText(t, publication.failure)}</Alert>
          )}
          {error !== null && error !== undefined && isUnsaved && (
            <p>{t('admin.boundary.edit.stillKept')}</p>
          )}
          <Loaded value={shown}>
            {(data) =>
              city && (
                <BoundaryWorkspace
                  {...{ city, data, api, works, map, checking, reread, stopReading }}
                  reading={draft.isFetching}
                  onDiscarded={tellDiscarded}
                  onNotPublished={tellNotPublished}
                  onFollowed={tellFollowed}
                  onFollow={(district) => {
                    const asked = askedFollowOf(city, data, district, publication.state);
                    const isOwn = works.ownership();
                    if (asked?.follow) setFollowing({ ...asked, isOwn });
                    else if (asked) void follow(asked, isOwn);
                  }}
                  onRefused={publication.again}
                  isPublishing={publication.isLocked}
                  publication={publication.state}
                  onPublish={(answer) => {
                    const asked =
                      publication.state && askedOf(city, data, answer, publication.state);
                    if (asked) setPublishing({ ...asked, isOwn: works.ownership() });
                  }}
                  onAct={sayNoMore}
                  onAnswer={keepAnswer}
                  onSaved={({ state }) =>
                    say({
                      kind: 'success',
                      text: `edit.${state === 'NONE' ? 'samePublished' : 'saved'}`,
                    })
                  }
                  onCheck={() => void check()}
                  onDiscard={() => setAsking(data)}
                />
              )
            }
          </Loaded>
        </>
      )}
      {publishing && (
        <PublishBordersDialog
          {...{ asked: publishing, timeOf, cityName: publishing.city.name[locale] }}
          onClose={() => setPublishing(undefined)}
          onConfirm={() => publish(publishing)}
        />
      )}
      {following && (
        <FollowDialog
          asked={following}
          onClose={() => setFollowing(undefined)}
          onConfirm={() => follow(following, following.isOwn)}
        />
      )}
      {asking?.draft && (
        <ConfirmDialog
          title={t('admin.boundary.discard.title')}
          text={t(`admin.boundary.discard.${asking.draft.savedByMe ? 'textMine' : 'textOther'}`, {
            ...{ city: cityName, time: timeOf(asking.draft.savedAt) },
          })}
          note={isUnsaved ? t('admin.boundary.edit.alsoUnsaved') : undefined}
          confirm={t('admin.boundary.discard.action')}
          onClose={() => setAsking(undefined)}
          onConfirm={() => discard(asking)}
        />
      )}
    </PanelPage>
  );
}
