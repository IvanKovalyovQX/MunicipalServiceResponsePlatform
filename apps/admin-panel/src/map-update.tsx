import type { CityMapUpdate, MapPublication, MapUpdate } from '@msrp/contracts';
import { toLocale, useTranslation, type TFunction } from '@msrp/i18n';
import { Actions, Button, LoneLink, NoticePlace, StatusPlace } from '@msrp/ui';
import { Loaded, problemText, toLoadable } from '@msrp/ui/app';
import { formatDay, formatTime } from '@msrp/ui/dates';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { AdminApi } from './api.ts';
import { ALL_CITIES } from './city-lists.ts';
import { hasStatus, UnknownCity } from './city-page.tsx';
import { goToHeading } from './go-to-heading.ts';
import { PanelPage, type PersonActions } from './panel-page.tsx';
import { ConfirmDialog } from './screens/confirm-dialog.tsx';
import { MapEffectsView, MapWarnings, NewDistricts } from './screens/map-effects.tsx';
import { MapReportView } from './screens/map-report.tsx';
import { MapSourceLine } from './screens/map-source-line.tsx';
import { PublishDialog } from './screens/publish-dialog.tsx';
import { ADMIN } from './session.ts';
import { useFocusBack } from './use-focus-back.ts';

/** What the page needs from the server. Stories give their own. */
export type MapUpdateApi = Pick<
  AdminApi,
  | 'listAdminCities'
  | 'getMapUpdate'
  | 'startMapUpdate'
  | 'cancelMapUpdate'
  | 'publishMapUpdate'
  | 'getMapEffects'
>;
export interface MapUpdatePageProps {
  readonly person: PersonActions;
  /** From the address. */
  readonly cityId: string;
  readonly api: MapUpdateApi;
  /** How often the state is read while the update runs. Stories do not wait so long. */
  readonly everyMs?: number;
}

const isIn = (update: MapUpdate | undefined, ...states: MapUpdate['state'][]) =>
  update !== undefined && states.includes(update.state);
const isRunning = (update: MapUpdate | undefined) =>
  isIn(update, 'QUEUED', 'PREPARING', 'CONFIRMED', 'PUBLISHING');
const hasChanges = (update: MapUpdate | undefined) =>
  isIn(update, 'READY') && !update?.report?.upToDate;
const canCancel = (update: MapUpdate | undefined) =>
  isIn(update, 'QUEUED', 'PREPARING') || hasChanges(update);
/** A message about a refusal is true only as long as this stays the same. */
const stepOf = (map: CityMapUpdate | undefined) => `${map?.update?.id}/${map?.update?.state}`;

/** What happens with the update, in the words of the page. */
function stateText(
  t: TFunction,
  { update, processAnswers, mapPublishedAt }: CityMapUpdate,
  say: Words,
) {
  if (!update) return undefined;
  const { state, failure, report, waitingForImport } = update;
  if (isIn(update, 'QUEUED', 'CONFIRMED') && !processAnswers) return t('admin.mapUpdate.silent');
  if (isIn(update, 'PREPARING', 'PUBLISHING') && waitingForImport)
    return t('admin.mapUpdate.otherImport');
  if (state === 'READY' && report?.upToDate) return t('admin.mapUpdate.upToDate');
  if (state === 'PUBLISHED') {
    const time = update.publishedAt && say.time(update.publishedAt);
    if (say.isNew) return t('admin.mapUpdate.first.published', { time });
    // Nobody can have an older map open.
    if (report && !report.mapPublishedAt) return t('admin.mapUpdate.first.publishedOpen', { time });
    return t('admin.mapUpdate.state.PUBLISHED', { time });
  }
  if (state === 'PUBLISHING' && say.isNew) return t('admin.mapUpdate.first.publishing');
  if (state !== 'FAILED') return t(`admin.mapUpdate.state.${state}`);
  const districts = (failure?.districts ?? []).map(say.name).join(', ');
  const code = failure?.code ?? 'INTERNAL';
  const reason =
    !mapPublishedAt && code in TO_CHECK
      ? t(`admin.mapUpdate.first.${TO_CHECK[code as keyof typeof TO_CHECK]}`)
      : t(`admin.mapUpdate.failure.${code}`, { districts });
  return t('admin.mapUpdate.state.FAILED', { reason });
}
/** What to check in the source, which can still be changed before the first map. */
const TO_CHECK = { NO_DISTRICTS: 'noDistricts', NO_OBJECTS: 'noObjects' } as const;
interface Words {
  /** The city was never open. */
  readonly isNew: boolean;
  readonly name: (name: CityMapUpdate['cityName']) => string;
  readonly time: (time: string) => string;
}

/** Kept without its text, so that it follows the language of the page. */
type Refusal = 'startRefused' | 'cancelRefused' | 'publishRefused' | { readonly failure: unknown };
const refusalText = (t: TFunction, why: Refusal) =>
  typeof why === 'string' ? t(`admin.mapUpdate.${why}`) : problemText(t, why.failure);

const KIND = { FAILED: 'error', READY: 'success', PUBLISHED: 'success' } as const;

/** ADM-01: compares the map of a city with fresh data, and publishes the result. */
export function MapUpdatePage({ person, cityId, api, everyMs = 5_000 }: MapUpdatePageProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const client = useQueryClient();
  const key = [ADMIN, 'map-update', cityId];
  const cities = useQuery({
    queryKey: ALL_CITIES,
    queryFn: ({ signal }) => api.listAdminCities(signal),
  });
  const city = cities.data?.find(({ id }) => id === cityId.toLowerCase());
  const isUnknown = cities.data !== undefined && !city;
  const map = useQuery({
    ...{ queryKey: key, enabled: !isUnknown },
    queryFn: ({ signal }) => api.getMapUpdate(cityId, signal),
    refetchInterval: ({ state }) => isRunning(state.data?.update) && everyMs,
  });
  const error = map.error ?? (city ? undefined : cities.error);
  const shown = toLoadable({
    // An old state is not shown after a failed reading: nobody knows whether it is still true.
    data: !error && city && map.data ? { ...map.data, timezone: city.timezone } : undefined,
    error,
    refetch: () => Promise.all([map.refetch(), ...(city ? [] : [cities.refetch()])]),
  });
  const current = shown.status === 'ready' ? shown.data.update : undefined;
  // Counted once for a report. They are the figures of that moment.
  const counted = useQuery({
    ...{ queryKey: [ADMIN, 'map-effects', cityId, current?.id], enabled: hasChanges(current) },
    ...{ staleTime: Infinity, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false },
    queryFn: ({ signal }) => api.getMapEffects(cityId, current!.id, signal),
  });
  const effects = toLoadable({
    ...{ data: counted.data, error: counted.error },
    // The update may have ended meanwhile, and then there is nothing to count.
    refetch: () => Promise.all([counted.refetch(), map.refetch()]),
  });
  const [starting, setStarting] = useState(false);
  /** The update that the open dialog is about. */
  const [asking, setAsking] = useState<{ what: 'cancel' | 'publish'; update: MapUpdate }>();
  const [refusal, setRefusal] = useState<{ id: number; why?: Refusal; step?: string }>({ id: 0 });
  const say = (why?: Refusal) => {
    const step = stepOf(client.getQueryData<CityMapUpdate>(key));
    setRefusal(({ id }) => ({ id: id + 1, ...(why && { why, step }) }));
  };
  useFocusBack(asking && { label: t(`admin.mapUpdate.${asking.what}`) });

  /** The answer of the server is newer than what is being read at this moment. */
  const keep = async (next: CityMapUpdate) => {
    await client.cancelQueries({ queryKey: key });
    client.setQueryData(key, next);
  };
  const start = async () => {
    setStarting(true);
    say();
    try {
      await keep(await api.startMapUpdate(cityId));
    } catch (failure) {
      const isRefused = hasStatus(failure, 409) || hasStatus(failure, 404);
      if (isRefused) await client.invalidateQueries({ queryKey: key });
      say(isRefused ? 'startRefused' : { failure });
    } finally {
      setStarting(false);
    }
  };
  /** Rejects when the dialog can show what is wrong. Otherwise it closes. */
  const settle = async (action: () => Promise<CityMapUpdate>, refused: Refusal) => {
    say();
    try {
      await keep(await action());
    } catch (failure) {
      if (!hasStatus(failure, 409) && !hasStatus(failure, 404)) throw failure;
      await client.invalidateQueries({ queryKey: key });
      say(refused);
    }
    setAsking(undefined);
  };
  const cancel = ({ id }: MapUpdate) =>
    settle(() => api.cancelMapUpdate(cityId, id), 'cancelRefused');
  const publish = ({ id }: MapUpdate, confirmation: MapPublication) =>
    settle(() => api.publishMapUpdate(cityId, id, confirmation), 'publishRefused');

  if (isUnknown || hasStatus(map.error, 404)) return <UnknownCity person={person} />;
  const isNew = city?.awaitsOpening === true;
  const nameOf: Words['name'] = (name) => name[locale];
  const data = shown.status === 'ready' ? shown.data : undefined;
  const update = data?.update;
  const timeOf = (time: string) => formatTime(time, city?.timezone ?? 'UTC', locale);
  const state = data && stateText(t, data, { name: nameOf, time: timeOf, isNew });
  const notices = data && [
    ...(data.enabled
      ? []
      : [t(isNew ? 'admin.mapUpdate.first.notOpen' : 'admin.mapUpdate.cityDisabled')]),
    ...(data.hasSource ? [] : [t('admin.mapUpdate.noSource')]),
    ...(data.hasSource && data.mapOutdated ? [t('admin.mapUpdate.outdated')] : []),
    ...(data.runningElsewhere
      ? [t('admin.mapUpdate.otherCity', { city: nameOf(data.runningElsewhere.name) })]
      : []),
  ];
  const canStart =
    data?.hasSource === true && !data.runningElsewhere && !isRunning(update) && !canCancel(update);
  const canPublish = hasChanges(update) && !data?.runningElsewhere && effects.status === 'ready';
  const cityName = city && nameOf(city.name);
  return (
    <PanelPage
      title={cityName ? t('admin.mapUpdate.title', { city: cityName }) : t('admin.name')}
      person={person}
      help="map-update"
    >
      <LoneLink>
        <Link to="/">{t('admin.allCities')}</Link>
      </LoneLink>
      <p>{t(isNew ? 'admin.mapUpdate.first.intro' : 'admin.mapUpdate.intro')}</p>
      {city?.source && <MapSourceLine source={city.source} />}
      <NoticePlace
        notice={
          refusal.why && refusal.step === stepOf(data)
            ? { id: refusal.id, kind: 'error', children: refusalText(t, refusal.why) }
            : undefined
        }
      />
      <StatusPlace notices={notices ?? []} />
      <NoticePlace
        // One place for every state: a change is read out, and a reading without one is not.
        notice={
          update && state
            ? { id: 0, kind: KIND[update.state as keyof typeof KIND] ?? 'info', children: state }
            : undefined
        }
      />
      <Loaded value={shown}>
        {({ mapPublishedAt, timezone }) => (
          <>
            {isNew && isIn(update, 'PUBLISHED') && <p>{t('admin.mapUpdate.first.next')}</p>}
            {update && (
              <p>
                {t(`admin.mapUpdate.${update.startedByMe ? 'startedByMe' : 'startedByOther'}`, {
                  time: timeOf(update.startedAt),
                })}
              </p>
            )}
            {update?.confirmedByMe !== undefined && (
              <p>
                {t(
                  `admin.mapUpdate.${update.confirmedByMe ? 'confirmedByMe' : 'confirmedByOther'}`,
                )}
              </p>
            )}
            <p>
              {mapPublishedAt
                ? t('admin.mapUpdate.published', {
                    date: formatDay(mapPublishedAt, timezone, locale),
                  })
                : t('admin.mapUpdate.notPublished')}
            </p>
            {update?.notDrawn !== undefined && update.notDrawn > 0 && (
              <p>{t('admin.mapUpdate.notDrawn', { count: update.notDrawn })}</p>
            )}
            {update?.report && isIn(update, 'PUBLISHED') && !isNew && (
              <NewDistricts report={update.report} />
            )}
            {/* `useFocusBack` finds the button here. */}
            <div data-actions="">
              <Actions>
                {canStart && (
                  <Leaving key="start">
                    <Button pending={starting} onClick={() => void start()}>
                      {t('admin.mapUpdate.start')}
                    </Button>
                  </Leaving>
                )}
                {update && canPublish && (
                  <Leaving key="publish">
                    <Button onClick={() => setAsking({ what: 'publish', update })}>
                      {t('admin.mapUpdate.publish')}
                    </Button>
                  </Leaving>
                )}
                {update && canCancel(update) && (
                  <Leaving key="cancel">
                    <Button
                      variant="secondary"
                      onClick={() => setAsking({ what: 'cancel', update })}
                    >
                      {t('admin.mapUpdate.cancel')}
                    </Button>
                  </Leaving>
                )}
              </Actions>
            </div>
            {update?.report && hasChanges(update) && (
              <>
                <MapEffectsView
                  key={update.id}
                  effects={effects}
                  report={isNew ? undefined : update.report}
                />
                <MapWarnings warnings={update.warnings ?? []} />
              </>
            )}
            {update?.report && <MapReportView report={update.report} timeZone={timezone} />}
          </>
        )}
      </Loaded>
      {asking?.what === 'cancel' && (
        <ConfirmDialog
          title={t('admin.mapUpdate.cancelTitle')}
          text={t('admin.mapUpdate.cancelText', { city: cityName })}
          confirm={t('admin.mapUpdate.cancel')}
          onClose={() => setAsking(undefined)}
          onConfirm={() => cancel(asking.update)}
        />
      )}
      {asking?.what === 'publish' && (
        <PublishDialog
          cityName={cityName ?? ''}
          enabled={data?.enabled !== false}
          isNew={isNew}
          warnings={asking.update.warnings ?? []}
          onClose={() => setAsking(undefined)}
          onConfirm={(confirmation) => publish(asking.update, confirmation)}
        />
      )}
    </PanelPage>
  );
}

/** A button that can disappear while it has the focus, which then goes to the start of the page. */
function Leaving({ children }: { children: ReactNode }) {
  const place = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const button = place.current;
    return () => {
      // Still on the page here, and gone right after.
      if (button?.contains(document.activeElement)) queueMicrotask(goToHeading);
    };
  }, []);
  return <span ref={place}>{children}</span>;
}
