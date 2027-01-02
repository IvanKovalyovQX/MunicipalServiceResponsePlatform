import type { BoundaryDraft } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import type { BoundaryMapProps } from '@msrp/map';
import { Button, LoneLink, NoticePlace, StatusPlace } from '@msrp/ui';
import { Loaded, toLoadable } from '@msrp/ui/app';
import { formatTime } from '@msrp/ui/dates';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ComponentType } from 'react';
import { Link } from 'react-router';
import type { AdminApi } from './api.ts';
import { LazyMap } from './boundary-map.tsx';
import { hasNoMap, isChanged, resultOf, type DiscardResult } from './boundary.ts';
import { goToHeading } from './go-to-heading.ts';
import { ALL_CITIES } from './city-lists.ts';
import { hasStatus, UnknownCity } from './city-page.tsx';
import { PanelPage, type PersonActions } from './panel-page.tsx';
import { BoundaryView } from './screens/boundary-view.tsx';
import { ConfirmDialog } from './screens/confirm-dialog.tsx';
import { ADMIN } from './session.ts';
import { useFocusBack } from './use-focus-back.ts';

/** What the page needs from the server. Stories give their own. */
export type BoundaryApi = Pick<
  AdminApi,
  'listAdminCities' | 'getBoundaryDraft' | 'discardBoundaryDraft'
>;
export interface BoundaryPageProps {
  readonly person: PersonActions;
  /** From the address. */
  readonly cityId: string;
  readonly api: BoundaryApi;
  readonly map?: ComponentType<BoundaryMapProps>;
}

const KIND = { done: 'success', gone: 'info', changed: 'error' } as const;

/** ADM-02, ADM-03, ADM-11: the borders of the districts of a city, and the draft of them. */
export function BoundaryPage({ person, cityId, api, map = LazyMap }: BoundaryPageProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const cities = useQuery({
    queryKey: ALL_CITIES,
    queryFn: ({ signal }) => api.listAdminCities(signal),
  });
  const city = cities.data?.find(({ id }) => id === cityId.toLowerCase());
  const isUnknown = cities.data !== undefined && !city;
  const draft = useQuery({
    ...{ queryKey: [ADMIN, 'boundary-draft', cityId], enabled: !isUnknown },
    // Read when the page opens, when it is asked to, and at no other time: what stands in an open
    // dialog must stay what was seen.
    ...{ gcTime: 0, staleTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false },
    queryFn: ({ signal }) => api.getBoundaryDraft(cityId, signal),
  });
  const error = draft.error ?? (city ? undefined : cities.error);
  const shown = toLoadable({
    // An old answer is not shown after a failed reading: nobody knows whether it is still true.
    data: !error && city ? draft.data : undefined,
    error,
    refetch: () => Promise.all([draft.refetch(), ...(city ? [] : [cities.refetch()])]),
  });
  /** The answer that the open dialog is about. */
  const [asking, setAsking] = useState<BoundaryDraft>();
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState<{ id: number; result?: DiscardResult }>({ id: 0 });
  const say = (result?: DiscardResult) =>
    setNotice(({ id }) => ({ id: id + 1, ...(result && { result }) }));
  useFocusBack(asking && { label: t('admin.boundary.discard.action') });

  /** Rejects when the dialog can show what is wrong. Otherwise it closes over a new reading. */
  const discard = async (seen: BoundaryDraft) => {
    say();
    let wasRefused = false;
    try {
      await api.discardBoundaryDraft(cityId, seen);
    } catch (failure) {
      if (!isChanged(failure)) throw failure;
      wasRefused = true;
    }
    // The answer of a discard says nothing about overlaps and gaps.
    const again = await draft.refetch();
    say(resultOf(wasRefused, again.error ? undefined : again.data));
    setAsking(undefined);
  };
  const hasChecked = useRef(false);
  const check = async () => {
    say();
    hasChecked.current = true;
    setChecking(true);
    await draft.refetch();
    setChecking(false);
  };

  useEffect(() => {
    if (!draft.error || !hasChecked.current) return;
    hasChecked.current = false;
    // The button that asked has gone with everything else of the answer before.
    if (document.activeElement === document.body) goToHeading();
  }, [draft.error]);

  if (isUnknown || hasStatus(draft.error, 404)) return <UnknownCity person={person} />;
  const cityName = city?.name[locale];
  const isWithoutMap = city !== undefined && hasNoMap(draft.error);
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
              notice.result && {
                ...{ id: notice.id, kind: KIND[notice.result] },
                children: t(`admin.boundary.discard.${notice.result}`),
              }
            }
          />
          <Loaded value={shown}>
            {(data) => (
              <BoundaryView {...{ data, map, checking }} onCheck={() => void check()}>
                <p>{t('admin.boundary.intro')}</p>
                <StatusPlace
                  notices={data.state === 'OUT_OF_DATE' ? [t('admin.boundary.outOfDate')] : []}
                />
                {data.draft ? (
                  <>
                    <p>
                      {t(`admin.boundary.${data.draft.savedByMe ? 'savedByMe' : 'savedByOther'}`, {
                        time: timeOf(data.draft.savedAt),
                      })}
                    </p>
                    <p>
                      {t('admin.boundary.changed', {
                        districts: data.draft.districts.map(({ name }) => name[locale]).join(', '),
                      })}
                    </p>
                    {/* `useFocusBack` finds the button here. */}
                    <div data-actions="">
                      <Button variant="secondary" onClick={() => setAsking(data)}>
                        {t('admin.boundary.discard.action')}
                      </Button>
                    </div>
                  </>
                ) : (
                  <p>{t('admin.boundary.noDraft')}</p>
                )}
              </BoundaryView>
            )}
          </Loaded>
        </>
      )}
      {asking?.draft && (
        <ConfirmDialog
          title={t('admin.boundary.discard.title')}
          text={t(`admin.boundary.discard.${asking.draft.savedByMe ? 'textMine' : 'textOther'}`, {
            ...{ city: cityName, time: timeOf(asking.draft.savedAt) },
          })}
          confirm={t('admin.boundary.discard.action')}
          onClose={() => setAsking(undefined)}
          onConfirm={() => discard(asking)}
        />
      )}
    </PanelPage>
  );
}
