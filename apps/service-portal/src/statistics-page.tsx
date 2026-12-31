import type { AnalyticsBreakdown, AnalyticsSummary, StaffMe } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Alert, StateMessage, StatusPlace } from '@msrp/ui';
import { Loaded, problemText, toLoadable } from '@msrp/ui/app';
import { formatDay, formatTime } from '@msrp/ui/complaints';
import { ApiError } from '@msrp/ui/http';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { helpFor } from './access.ts';
import { PortalPage } from './portal-page.tsx';
import { statisticsQuery, useCities } from './queries.ts';
import { saveLocale } from './session.ts';
import { Protected } from './staff-pages.tsx';
import { Alerts } from './statistics/alerts.tsx';
import { PartFields, PartTables } from './statistics/breakdown.tsx';
import { CityField, PeriodFields, type Calendar } from './statistics/choice-fields.tsx';
import { ReportActions } from './statistics/export/report-actions.tsx';
import { Figures, OverdueNow } from './statistics/figures.tsx';
import { noticesOf } from './statistics/parts.ts';
import { inCity, periodAt, readChoice, toQuery, type Choice } from './statistics/periods.ts';
import styles from './statistics/statistics.module.css';

export const StatisticsPage = () => (
  <Protected key="/statistics" path="/statistics">
    {(me) => <Statistics me={me} />}
  </Protected>
);

/** What the answer says is not possible, and only that. A city can be unknown only when chosen. */
function refusedBy(error: unknown): (keyof Choice)[] {
  if (!(error instanceof ApiError)) return [];
  if (error.status === 404) return ['cityId'];
  const named = error.status === 400 ? error.errors.map(({ field }) => field) : [];
  return (['period', 'districtId', 'departmentId'] as const).filter((name) => named.includes(name));
}

/** What the fields offer. It stays while another choice is read, so the focus in them does. */
interface Known extends Calendar {
  readonly cityId?: string;
  readonly breakdown: AnalyticsBreakdown | null;
}

/** ANL-01: how the city handles complaints. The choice stays in the address. */
function Statistics({ me }: { me: StaffMe }) {
  const { t } = useTranslation();
  const [query, setQuery] = useSearchParams();
  const choice = readChoice(query, me.role);
  const change = (next: Choice) => setQuery(toQuery(next), { replace: true });
  const needsCity = me.role === 'PLATFORM_ADMIN';
  const summary = useQuery({
    ...statisticsQuery(me.id, choice),
    enabled: !needsCity || choice.cityId !== undefined,
  });

  // A city, a district or a department that is not there, and a future period, are not kept.
  const { error } = summary;
  const refused = refusedBy(error);
  const possible = Object.entries(choice).filter(([name]) => !refused.some((it) => it === name));
  const address = toQuery(Object.fromEntries(possible));
  const isWrong = query.toString() !== address;
  useEffect(() => {
    if (isWrong) setQuery(address, { replace: true });
  }, [isWrong, address, setQuery]);

  // The file names the city. A list that failed once is not awaited: the file says so instead.
  const cities = useCities(needsCity);
  const isCityAwaited = needsCity && cities.isPending && cities.errorUpdateCount === 0;
  // By the answer: a member of staff can have been moved to another city since the sign-in.
  const city = [me.city, ...(cities.data ?? [])].find((it) => it?.id === summary.data?.cityId);

  const [known, setKnown] = useState<Known>();
  const { today, firstDay, breakdown } = summary.data ?? {};
  const isNews =
    today !== undefined &&
    firstDay !== undefined &&
    breakdown !== undefined &&
    (known?.today !== today ||
      known.firstDay !== firstDay ||
      known.breakdown !== breakdown ||
      known.cityId !== choice.cityId);
  if (isNews) setKnown({ today, firstDay, breakdown, cityId: choice.cityId });
  const calendar = known && known.cityId === choice.cityId ? known : undefined;

  // "Show all" holds for one city, whatever else is chosen or read again.
  const [opened, setOpened] = useState<Pick<Choice, 'cityId'>>();
  if (opened && opened.cityId !== choice.cityId) setOpened(undefined);

  const fields = useRef<HTMLDivElement>(null);
  const focusOn = (name: string) =>
    fields.current?.querySelector<HTMLElement>(`[name="${name}"]`)?.focus();
  // "Try again" is gone when the districts and departments are there, and the focus with it.
  const isAwaited = useRef(false);
  const hasParts = !!calendar?.breakdown;
  useEffect(() => {
    const isLost = document.activeElement === document.body;
    if (hasParts && isAwaited.current && isLost) focusOn('districtId');
    if (hasParts) isAwaited.current = false;
  }, [hasParts]);
  const refetch = () => void summary.refetch({ cancelRefetch: false });

  return (
    <PortalPage
      broad
      me={me}
      onLanguage={saveLocale}
      title={t('statistics.title')}
      help={helpFor(me.role, '/statistics')}
    >
      <div ref={fields} className={styles.choice}>
        {needsCity && (
          <Cities cityId={choice.cityId} onChange={(cityId) => change(inCity(choice, cityId))} />
        )}
        {calendar && (
          <PeriodFields
            calendar={calendar}
            period={choice.period ?? periodAt('month', calendar.today)}
            onChange={(period) => change({ ...choice, period })}
          />
        )}
        {calendar?.breakdown && (
          <PartFields
            breakdown={calendar.breakdown}
            choice={choice}
            onChoose={(dimension, id) => change({ ...choice, [dimension]: id })}
          />
        )}
      </div>
      {needsCity && choice.cityId === undefined ? (
        <p>{t('statistics.chooseCity')}</p>
      ) : (
        <div className={styles.content}>
          <State summary={summary.data} />
          {summary.isRefetchError && (
            // Repeated news is read out again only in a new element.
            <Alert key={summary.errorUpdateCount} kind="error">
              {problemText(t, error)}
            </Alert>
          )}
          <Loaded value={isWrong ? { status: 'loading' } : toLoadable(summary)}>
            {(data) => (
              <div className={styles.content}>
                {data.breakdown && (
                  <Alerts
                    breakdown={data.breakdown}
                    isOpen={opened !== undefined}
                    onShowAll={() => setOpened({ cityId: choice.cityId })}
                  />
                )}
                {!data.breakdown && data.history !== 'PREPARING' && (
                  <p>{t('statistics.alert.unknown')}</p>
                )}
                <Content summary={data} />
                {data.breakdown && (
                  <>
                    <p className={styles.note}>{t('statistics.transferred')}</p>
                    <PartTables
                      breakdown={data.breakdown}
                      choice={choice}
                      onChoose={(dimension, id) => {
                        // Its table goes away with the button that was pressed.
                        focusOn(dimension);
                        change({ ...choice, [dimension]: id });
                      }}
                    />
                  </>
                )}
                {!data.breakdown && data.history !== 'PREPARING' && (
                  <StateMessage
                    compact
                    kind="error"
                    text={t('statistics.partsUnavailable')}
                    action={{
                      label: t('state.retry'),
                      onClick: () => {
                        isAwaited.current = true;
                        refetch();
                      },
                    }}
                  />
                )}
                <ReportActions
                  key={address}
                  isReady={data.history !== 'PREPARING' && !isCityAwaited}
                  isRefreshing={summary.isFetching}
                  onRefresh={refetch}
                  summary={data}
                  choice={choice}
                  cityName={city?.name ?? null}
                  isRefreshFailed={summary.isRefetchError}
                />
              </div>
            )}
          </Loaded>
        </div>
      )}
    </PortalPage>
  );
}

function Cities(props: { cityId: string | undefined; onChange: (cityId: string) => void }) {
  const cities = useCities();
  return (
    <Loaded value={toLoadable(cities)}>{(items) => <CityField cities={items} {...props} />}</Loaded>
  );
}

/** ANL-08: until when the figures are known, and what may be wrong with them. */
function State({ summary }: { summary: AnalyticsSummary | undefined }) {
  const { t, i18n } = useTranslation();
  if (!summary) return <StatusPlace notices={[]} />;
  const { upToDateAt, timezone } = summary;
  return (
    <StatusPlace notices={noticesOf(summary).map((key) => t(key))}>
      {upToDateAt !== null && (
        <p>
          {t('statistics.asOf', {
            time: formatTime(upToDateAt, timezone, toLocale(i18n.language)),
          })}
        </p>
      )}
    </StatusPlace>
  );
}

function Content({ summary }: { summary: AnalyticsSummary }) {
  const { t, i18n } = useTranslation();
  const { period, previousPeriod, current, previous, overdueNow } = summary;
  // The facts are being collected: zeros would not be true.
  if (!current || !previous || !overdueNow) return null;
  // Days of the calendar, which no time zone may move.
  const day = (value: string) => formatDay(value, 'UTC', toLocale(i18n.language));
  return (
    <>
      <p>
        {t('statistics.ranges', {
          ...{ from: day(period.from), to: day(period.to) },
          ...{ previousFrom: day(previousPeriod.from), previousTo: day(previousPeriod.to) },
        })}
      </p>
      <Figures current={current} previous={previous} />
      <OverdueNow {...overdueNow} />
    </>
  );
}
