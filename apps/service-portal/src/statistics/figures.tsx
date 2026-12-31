import type { AnalyticsFigures, AnalyticsSummary } from '@msrp/contracts';
import { formatShare, NO_FIGURE } from '@msrp/contracts/statistics';
import { toLocale, useTranslation } from '@msrp/i18n';
import { DataList, Details, Spoken } from '@msrp/ui';
import { useRef } from 'react';
import { rowsOf, type Metric } from './parts.ts';
import styles from './statistics.module.css';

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
