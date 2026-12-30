import type { AnalyticsFigures, AnalyticsSummary } from '@msrp/contracts';
import {
  formatAverage,
  formatAverageDifference,
  formatCountDifference,
  formatShare,
  formatShareDifference,
  NO_FIGURE,
} from '@msrp/contracts/statistics';
import { toLocale, useTranslation, type Locale } from '@msrp/i18n';
import { DataList, Details, Spoken } from '@msrp/ui';
import { useRef } from 'react';
import styles from './statistics.module.css';

type Metric = 'submitted' | 'resolved' | 'rejected' | 'average' | 'onTime' | 'reopened';
interface Row {
  readonly id: Metric;
  readonly current: string;
  readonly previous: string;
  readonly difference: string;
}

function rowsOf(current: AnalyticsFigures, previous: AnalyticsFigures, locale: Locale): Row[] {
  const count = (id: Metric, field: 'submitted' | 'closed'): Row => ({
    id,
    ...{ current: String(current[field]), previous: String(previous[field]) },
    difference: formatCountDifference(current[field], previous[field]),
  });
  const share = (
    id: Metric,
    of: (figures: AnalyticsFigures) => { part: number; whole: number },
  ): Row => ({
    id,
    ...{ current: formatShare(of(current), locale), previous: formatShare(of(previous), locale) },
    difference: formatShareDifference(of(current), of(previous), locale),
  });
  const time = ({ resolutionSeconds: seconds, closed }: AnalyticsFigures) => ({
    ...{ seconds, count: closed },
  });
  return [
    count('submitted', 'submitted'),
    count('resolved', 'closed'),
    share('rejected', ({ rejected, closed }) => ({ part: rejected, whole: closed + rejected })),
    {
      id: 'average',
      current: formatAverage(time(current), locale),
      previous: formatAverage(time(previous), locale),
      difference: formatAverageDifference(time(current), time(previous), locale),
    },
    share('onTime', ({ onTime, closed }) => ({ part: onTime, whole: closed })),
    share('reopened', ({ reopened, closed }) => ({ part: reopened, whole: closed })),
  ];
}

function Figure({ text }: { text: string }) {
  const { t } = useTranslation();
  return text === NO_FIGURE ? <Spoken sign={text} words={t('statistics.noData')} /> : text;
}

export interface FiguresProps {
  readonly current: AnalyticsFigures;
  readonly previous: AnalyticsFigures;
}

/** ANL-02: each metric in the chosen period and in the one before. */
export function Figures({ current, previous }: FiguresProps) {
  const { t, i18n } = useTranslation();
  const place = useRef<HTMLDivElement>(null);
  const name = (id: Metric) => (
    <>
      <strong>{t(`statistics.name.${id}`)}</strong>
      <span className={styles.note}>{t(`statistics.about.${id}`)}</span>
    </>
  );
  const COLUMNS = ['current', 'previous', 'difference'] as const;
  return (
    <DataList
      place={place}
      label={t('statistics.figures')}
      columns={[t('statistics.metric'), ...COLUMNS.map((column) => t(`statistics.${column}`))]}
      widths={['40%', undefined, undefined, undefined]}
      items={rowsOf(current, previous, toLocale(i18n.language))}
      cells={(row) => [name(row.id), ...COLUMNS.map((column) => <Figure text={row[column]} />)]}
      card={(row) => (
        <>
          {name(row.id)}
          <Details
            items={COLUMNS.map((column) => ({
              term: t(`statistics.${column}`),
              value: <Figure text={row[column]} />,
            }))}
          />
        </>
      )}
    />
  );
}

/** Of this moment, so without a period and a comparison. */
export function OverdueNow({ active, overdue }: NonNullable<AnalyticsSummary['overdueNow']>) {
  const { t, i18n } = useTranslation();
  return (
    <section className={styles.overdue}>
      <h2>{t('statistics.name.overdue')}</h2>
      <p>
        <strong>
          <Figure text={formatShare({ part: overdue, whole: active }, toLocale(i18n.language))} />
        </strong>
      </p>
      <p className={styles.note}>{t('statistics.about.overdue')}</p>
    </section>
  );
}
