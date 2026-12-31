import type {
  AnalyticsFigures,
  AnalyticsPart,
  AnalyticsSummary,
  LocalizedText,
} from '@msrp/contracts';
import {
  hoursDifference,
  hoursOf,
  inOrder,
  percentDifference,
  percentOf,
} from '@msrp/contracts/statistics';
import type { Locale, TFunction } from '@msrp/i18n';
import { formatDay, formatTime } from '@msrp/ui/dates';
import { DIMENSIONS, measuresOf, nameOf, NAMES, noticesOf, type Dimension } from '../parts.ts';
import { periodName, type Choice } from '../periods.ts';

/** Text, a number with its decimals, or no figure. */
export type Cell = string | { readonly value: number; readonly decimals: 0 | 1 } | null;
export type Line = readonly Cell[];

/** The statistics page as plain data (ANL-06), for every format of a file. */
export interface Report {
  readonly title: string;
  /** Of what these figures are: city, periods, filters and times. */
  readonly facts: readonly (readonly string[])[];
  readonly warnings: readonly string[];
  readonly columns: readonly string[];
  readonly rows: readonly Line[];
  readonly notes: readonly string[];
}

/** All that a file is made of. Nothing about the person who makes it (ANL-07). */
export interface ReportInput {
  readonly summary: AnalyticsSummary;
  /** The filters that the summary was read for. */
  readonly choice: Pick<Choice, 'districtId' | 'departmentId'>;
  readonly cityName: LocalizedText | null;
  /** The last reading failed, and the page still shows the figures of the one before. */
  readonly isRefreshFailed: boolean;
  readonly createdAt: Date;
  readonly locale: Locale;
  readonly t: TFunction;
}

const count = (value: number): Cell => ({ value, decimals: 0 });
const share = (value: number | null): Cell => (value === null ? null : { value, decimals: 1 });
const hours = (value: number | null): Cell => (value === null ? null : count(value));

function columnsOf(t: TFunction): string[] {
  return [
    t('statistics.export.section'),
    t('statistics.export.name'),
    t('statistics.name.submitted'),
    t('statistics.name.resolved'),
    t('statistics.export.rejected'),
    t('statistics.name.rejected'),
    t('statistics.export.averageHours'),
    t('statistics.export.onTime'),
    t('statistics.name.onTime'),
    t('statistics.export.reopened'),
    t('statistics.name.reopened'),
    t('statistics.export.activeNow'),
    t('statistics.name.overdue'),
    t('statistics.export.overdueShare'),
  ];
}

function figuresOf(figures: AnalyticsFigures): Cell[] {
  const { rejected, average, onTime, reopened } = measuresOf(figures);
  return [
    ...[count(figures.submitted), count(figures.closed)],
    ...[count(figures.rejected), share(percentOf(rejected))],
    hours(hoursOf(average)),
    ...[count(figures.onTime), share(percentOf(onTime))],
    ...[count(figures.reopened), share(percentOf(reopened))],
  ];
}

/** Of the values in the two rows above it, so that a reader gets the same by subtracting them. */
function differencesOf(current: AnalyticsFigures, previous: AnalyticsFigures): Cell[] {
  const [now, before] = [measuresOf(current), measuresOf(previous)];
  const counts = (id: 'submitted' | 'closed' | 'rejected' | 'onTime' | 'reopened') =>
    count(current[id] - previous[id]);
  const shares = (id: 'rejected' | 'onTime' | 'reopened') =>
    share(percentDifference(now[id], before[id]));
  return [
    ...[counts('submitted'), counts('closed')],
    ...[counts('rejected'), shares('rejected')],
    hours(hoursDifference(now.average, before.average)),
    ...[counts('onTime'), shares('onTime')],
    ...[counts('reopened'), shares('reopened')],
  ];
}

const overdueOf = ({ active, overdue }: AnalyticsPart['overdueNow']): Cell[] => [
  ...[count(active), count(overdue), share(percentOf({ part: overdue, whole: active }))],
];
/** Overdue complaints are of this moment, so a period before has none. */
const NOT_OF_A_PERIOD: Cell[] = [null, null, null];

function rowsOf({ summary, choice, locale, t }: ReportInput): Line[] {
  const { current, previous, overdueNow, breakdown } = summary;
  if (!current || !previous || !overdueNow) throw new Error('There are no figures to export');
  const section = t('statistics.figures');
  const parts = NAMES.filter((dimension) => choice[dimension] === undefined).flatMap(
    (dimension) => {
      const { list, table } = DIMENSIONS[dimension];
      return inOrder(breakdown?.[list] ?? [], locale).map((part) => [
        ...[t(table), nameOf(t, dimension, part, locale)],
        ...[...figuresOf(part.current), ...overdueOf(part.overdueNow)],
      ]);
    },
  );
  return [
    [section, t('statistics.current'), ...figuresOf(current), ...overdueOf(overdueNow)],
    [section, t('statistics.previous'), ...figuresOf(previous), ...NOT_OF_A_PERIOD],
    [section, t('statistics.difference'), ...differencesOf(current, previous), ...NOT_OF_A_PERIOD],
    ...parts,
  ];
}

export function reportOf(input: ReportInput): Report {
  const { summary, choice, cityName, isRefreshFailed, createdAt, locale, t } = input;
  const { period, previousPeriod, breakdown, upToDateAt, timezone } = summary;
  const unavailable = t('statistics.export.nameUnavailable');
  // Days of the calendar, which no time zone may move.
  const day = (value: string) => formatDay(value, 'UTC', locale);
  const time = (value: string | Date) => formatTime(value, timezone, locale);
  const periodOf = ({ id, from, to }: { id: string; from: string; to: string }) =>
    `${periodName(t, id, locale)} (${day(from)} – ${day(to)})`;
  const chosen = (dimension: Dimension) => {
    const { list, all } = DIMENSIONS[dimension];
    const id = choice[dimension];
    if (id === undefined) return t(all);
    const part = breakdown?.[list].find((it) => it.id === id);
    return part ? nameOf(t, dimension, part, locale) : unavailable;
  };
  return {
    title: t('statistics.title'),
    facts: [
      [t('statistics.city'), cityName?.[locale] ?? unavailable],
      [t('statistics.current'), periodOf(period)],
      [t('statistics.previous'), periodOf(previousPeriod)],
      ...NAMES.map((dimension) => [t(DIMENSIONS[dimension].one), chosen(dimension)]),
      ...(upToDateAt === null ? [] : [[t('statistics.asOf', { time: time(upToDateAt) })]]),
      [t('statistics.export.createdAt', { time: time(createdAt) })],
    ],
    warnings: [
      ...noticesOf(summary).map((key) => t(key)),
      ...(breakdown ? [] : [t('statistics.partsUnavailable')]),
      ...(isRefreshFailed ? [t('statistics.export.refreshFailed')] : []),
    ],
    columns: columnsOf(t),
    rows: rowsOf(input),
    notes: breakdown ? [t('statistics.transferred')] : [],
  };
}

/** The report from top to bottom, the same for CSV and XLSX. A line without cells is empty. */
export const linesOf = ({ title, facts, warnings, columns, rows, notes }: Report): Line[] => [
  ...[[title], ...facts, ...warnings.map((text) => [text]), []],
  ...[columns, ...rows],
  ...(notes.length > 0 ? [[], ...notes.map((text) => [text])] : []),
];
