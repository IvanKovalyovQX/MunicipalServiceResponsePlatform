import type { AnalyticsBreakdown, AnalyticsPart } from '@msrp/contracts';
import { formatShare, inOrder } from '@msrp/contracts/statistics';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Button, DataList, Details, SelectField } from '@msrp/ui';
import { useRef } from 'react';
import { Figure, valuesOf } from './figures.tsx';
import { canBeChosen, DIMENSIONS, METRICS, nameOf, NAMES, type Dimension } from './parts.ts';
import type { Choice } from './periods.ts';
import styles from './statistics.module.css';

interface PartsProps {
  readonly breakdown: AnalyticsBreakdown;
  readonly choice: Choice;
  /** Without an ID everything is meant. */
  readonly onChoose: (dimension: Dimension, id: string | undefined) => void;
}

export function PartFields({ breakdown, choice, onChoose }: PartsProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  return NAMES.map((dimension) => {
    const { list, one, all } = DIMENSIONS[dimension];
    const parts = inOrder(breakdown[list], locale).filter(canBeChosen);
    return (
      <SelectField
        key={dimension}
        label={t(one)}
        name={dimension}
        value={choice[dimension] ?? ''}
        options={[
          { value: '', label: t(all) },
          ...parts.map((part) => ({ value: part.id, label: nameOf(t, dimension, part, locale) })),
        ]}
        onChange={(id) => onChoose(dimension, id || undefined)}
      />
    );
  });
}

/** Every district and every department for the period, unless one of them is chosen (D-01). */
export function PartTables(props: PartsProps) {
  return NAMES.filter((dimension) => props.choice[dimension] === undefined).map((dimension) => (
    <PartTable key={dimension} dimension={dimension} {...props} />
  ));
}

function PartTable({ dimension, breakdown, onChoose }: PartsProps & { dimension: Dimension }) {
  const { t, i18n } = useTranslation();
  const place = useRef<HTMLDivElement>(null);
  const locale = toLocale(i18n.language);
  const { list, one, table } = DIMENSIONS[dimension];
  const name = (part: AnalyticsPart) => {
    const text = nameOf(t, dimension, part, locale);
    if (!canBeChosen(part)) return <strong>{text}</strong>;
    return (
      <Button variant="secondary" onClick={() => onChoose(dimension, part.id)}>
        {text}
      </Button>
    );
  };
  const metrics = [...METRICS, 'overdue' as const].map((id) => t(`statistics.name.${id}`));
  const values = ({ current, overdueNow: { active, overdue } }: AnalyticsPart) => {
    const own = valuesOf(current, locale);
    return [
      ...METRICS.map((id) => own[id]),
      formatShare({ part: overdue, whole: active }, locale),
    ].map((text) => <Figure text={text} />);
  };
  return (
    <section className={styles.parts}>
      <h2>{t(table)}</h2>
      <DataList
        place={place}
        label={t(table)}
        columns={[t(one), ...metrics]}
        widths={['18%', '10%', '11%', ...metrics.slice(2).map(() => undefined)]}
        items={inOrder(breakdown[list], locale)}
        cells={(part) => [name(part), ...values(part)]}
        card={(part) => {
          const own = values(part);
          return (
            <>
              {name(part)}
              <Details items={metrics.map((term, index) => ({ term, value: own[index] }))} />
            </>
          );
        }}
      />
    </section>
  );
}
