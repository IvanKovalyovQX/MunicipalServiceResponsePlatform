import type { AnalyticsBreakdown, AnalyticsPart } from '@msrp/contracts';
import { formatShare, inOrder } from '@msrp/contracts/statistics';
import { toLocale, useTranslation, type Locale, type TFunction } from '@msrp/i18n';
import { Button, DataList, Details, SelectField } from '@msrp/ui';
import { useRef } from 'react';
import { Figure, METRICS, valuesOf } from './figures.tsx';
import type { Choice } from './periods.ts';
import styles from './statistics.module.css';

/** The two ways to divide a city (ANL-01), with their texts. */
const DIMENSIONS = {
  districtId: {
    list: 'districts',
    one: 'statistics.district',
    all: 'statistics.allDistricts',
    table: 'statistics.byDistrict',
    unknown: 'statistics.unknownDistrict',
    inactive: 'statistics.inactiveDistrict',
  },
  departmentId: {
    list: 'departments',
    one: 'statistics.department',
    all: 'statistics.allDepartments',
    table: 'statistics.byDepartment',
    unknown: 'statistics.unknownDepartment',
    inactive: 'statistics.inactiveDepartment',
  },
} as const;
type Dimension = keyof typeof DIMENSIONS;
const NAMES = ['districtId', 'departmentId'] as const satisfies Dimension[];

/** What the catalog does not know cannot be asked for. */
const canBeChosen = ({ id }: AnalyticsPart) => id !== 'unknown';

export function nameOf(
  t: TFunction,
  dimension: Dimension,
  part: AnalyticsPart,
  locale: Locale,
): string {
  const { unknown, inactive } = DIMENSIONS[dimension];
  if (part.name === null) return t(canBeChosen(part) ? 'statistics.noDepartment' : unknown);
  const name = part.name[locale];
  return part.isActive ? name : t(inactive, { name });
}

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
