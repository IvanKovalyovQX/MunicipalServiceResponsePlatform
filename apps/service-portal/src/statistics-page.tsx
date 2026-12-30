import type { AnalyticsSummary, StaffMe } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Actions, Alert, Button, StatusPlace } from '@msrp/ui';
import { Loaded, problemText, toLoadable } from '@msrp/ui/app';
import { formatDay, formatTime } from '@msrp/ui/complaints';
import { ApiError } from '@msrp/ui/http';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { PortalPage } from './portal-page.tsx';
import { statisticsQuery, useCities } from './queries.ts';
import { saveLocale } from './session.ts';
import { Protected } from './staff-pages.tsx';
import { CityField, PeriodFields, type Calendar } from './statistics/choice-fields.tsx';
import { Figures, OverdueNow } from './statistics/figures.tsx';
import { periodAt, readChoice, toQuery, type Choice } from './statistics/periods.ts';
import styles from './statistics/statistics.module.css';

export const StatisticsPage = () => (
  <Protected key="/statistics" path="/statistics">
    {(me) => <Statistics me={me} />}
  </Protected>
);

const hasStatus = (error: unknown, status: number) =>
  error instanceof ApiError && error.status === status;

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

  // A city that is not there any more, and a period that has not begun, are not kept.
  const { error } = summary;
  const isUnknownCity = needsCity && hasStatus(error, 404);
  const isFuture = choice.period !== undefined && hasStatus(error, 400);
  const possible: Choice = {
    ...(choice.period !== undefined && !isFuture ? { period: choice.period } : {}),
    ...(choice.cityId !== undefined && !isUnknownCity ? { cityId: choice.cityId } : {}),
  };
  const address = toQuery(possible);
  const isWrong = query.toString() !== address;
  useEffect(() => {
    if (isWrong) setQuery(address, { replace: true });
  }, [isWrong, address, setQuery]);

  // Stays while another period is read, so that the fields and the focus in them do.
  const [known, setKnown] = useState<Calendar & { readonly cityId?: string }>();
  const { today, firstDay } = summary.data ?? {};
  const isNews =
    today !== undefined &&
    firstDay !== undefined &&
    (known?.today !== today || known.firstDay !== firstDay || known.cityId !== choice.cityId);
  if (isNews) setKnown({ today, firstDay, cityId: choice.cityId });
  const calendar = known && known.cityId === choice.cityId ? known : undefined;

  return (
    <PortalPage broad me={me} onLanguage={saveLocale} title={t('statistics.title')}>
      <div className={styles.choice}>
        {needsCity && (
          <Cities cityId={choice.cityId} onChange={(cityId) => change({ ...choice, cityId })} />
        )}
        {calendar && (
          <PeriodFields
            calendar={calendar}
            period={choice.period ?? periodAt('month', calendar.today)}
            onChange={(period) => change({ ...choice, period })}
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
                <Content summary={data} />
                <Actions>
                  <Button
                    variant="secondary"
                    pending={summary.isFetching}
                    onClick={() => void summary.refetch({ cancelRefetch: false })}
                  >
                    {t('statistics.refresh')}
                  </Button>
                </Actions>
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
  const { upToDateAt, isLate, history, timezone } = summary;
  const notices = [
    history === 'PREPARING' && t('statistics.preparing'),
    upToDateAt === null && t('statistics.unknownTime'),
    upToDateAt !== null && isLate && t('statistics.late'),
    history === 'INCOMPLETE' && t('statistics.incomplete'),
  ].filter((text) => text !== false);
  return (
    <StatusPlace notices={notices}>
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
