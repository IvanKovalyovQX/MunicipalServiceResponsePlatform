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

export const METRICS = [
  'submitted',
  'resolved',
  'rejected',
  'average',
  'onTime',
  'reopened',
] as const;
type Metric = (typeof METRICS)[number];
interface Row {
  readonly id: Metric;
  readonly current: string;
  readonly previous: string;
  readonly difference: string;
}

/** Parts and averages that both the figures and the rows of districts and departments show. */
const measuresOf = (figures: AnalyticsFigures) => {
  const { closed, rejected, onTime, reopened, resolutionSeconds } = figures;
  return {
    rejected: { part: rejected, whole: closed + rejected },
    average: { seconds: resolutionSeconds, count: closed },
    onTime: { part: onTime, whole: closed },
    reopened: { part: reopened, whole: closed },
  };
};

/** The values of one period, in the order of the metrics. */
export function valuesOf(figures: AnalyticsFigures, locale: Locale): Record<Metric, string> {
  const { rejected, average, onTime, reopened } = measuresOf(figures);
  return {
    submitted: String(figures.submitted),
    resolved: String(figures.closed),
    rejected: formatShare(rejected, locale),
    average: formatAverage(average, locale),
    onTime: formatShare(onTime, locale),
    reopened: formatShare(reopened, locale),
  };
}

function rowsOf(current: AnalyticsFigures, previous: AnalyticsFigures, locale: Locale): Row[] {
  const [now, before] = [measuresOf(current), measuresOf(previous)];
  const share = (id: 'rejected' | 'onTime' | 'reopened') =>
    formatShareDifference(now[id], before[id], locale);
  const differences: Record<Metric, string> = {
    submitted: formatCountDifference(current.submitted, previous.submitted),
    resolved: formatCountDifference(current.closed, previous.closed),
    ...{ rejected: share('rejected'), onTime: share('onTime'), reopened: share('reopened') },
    average: formatAverageDifference(now.average, before.average, locale),
  };
  const [values, valuesBefore] = [valuesOf(current, locale), valuesOf(previous, locale)];
  return METRICS.map((id) => ({
    ...{ id, current: values[id], previous: valuesBefore[id], difference: differences[id] },
  }));
}

export function Figure({ text }: { text: string }) {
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
