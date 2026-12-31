import type { Locale } from '@msrp/i18n';
import type { Row } from '../export/report-fixtures.ts';
import { PERIODS, scopeOf, type Filter, type PeriodId } from './answers.ts';
import type { Dataset } from './dataset.ts';

/**
 * For the tests: what the page and the files have to say, worked out from the reference dataset by
 * the approved rules (spec 3). Nothing of the product that rounds, writes or orders values is used
 * here, so that a fault there is seen. All texts are typed.
 */
const WORDS = {
  en: {
    ...{ of: 'of', point: '.', points: 'pp', day: 'd', hour: 'h' },
    metrics: ['Submitted', 'Resolved', 'Rejected, %', 'Average resolution time'],
    shares: ['Resolved on time, %', 'Reopened, %'],
    rows: ['Selected period', 'Period before', 'Difference'],
    sections: ['Figures', 'By district', 'By department'],
    districts: { North: 'North', South: 'South' },
    departments: {
      ...{ Lighting: 'Lighting', Parks: 'Parks', Roads: 'Roads' },
      'No department': 'No department',
    },
  },
  uk: {
    ...{ of: 'з', point: ',', points: 'в. п.', day: 'дн', hour: 'год' },
    metrics: ['Подано', 'Вирішено', 'Відхилено, %', 'Середній час вирішення'],
    shares: ['Вирішено вчасно, %', 'Повторно відкрито, %'],
    rows: ['Вибраний період', 'Попередній період', 'Різниця'],
    sections: ['Показники', 'За районами', 'За службами'],
    // In the order of the Ukrainian alphabet.
    districts: { South: 'Південний', North: 'Північний' },
    departments: {
      ...{ Roads: 'Дороги', Lighting: 'Освітлення', Parks: 'Парки' },
      'No department': 'Без служби',
    },
  },
} as const;

/** Half up. */
function nearest(value: number, by: number): number {
  const rest = value % by;
  return (value - rest) / by + (rest * 2 >= by ? 1 : 0);
}

/** The six metrics as numbers: shares in tenths of a percent, time in hours. */
function measured([submitted, closed, rejected, onTime, reopened, seconds]: Row) {
  const share = (part: number, whole: number) =>
    ({ part, whole, tenths: whole === 0 ? null : nearest(part * 1000, whole) }) as const;
  const hours = closed === 0 ? null : nearest(seconds, closed * 3600);
  if (hours === 0) throw new Error('The dataset has no average below an hour');
  return {
    ...{ submitted, closed, hours, rejected: share(rejected, closed + rejected) },
    ...{ onTime: share(onTime, closed), reopened: share(reopened, closed) },
  };
}
type Measured = ReturnType<typeof measured>;
type Share = Measured['onTime'];
const less = (one: number | null, other: number | null) =>
  one === null || other === null ? null : one - other;

/* As the page and the PDF write it. */
const DASH = '—';
const decimal = (tenths: number, point: string) =>
  `${(tenths - (tenths % 10)) / 10}${point}${tenths % 10}`;
const signed = (value: number, text: string) =>
  `${value > 0 ? '+' : value < 0 ? '\u2212' : ''}${text}`;

function writer(locale: Locale) {
  const { of, point, points, day, hour } = WORDS[locale];
  const share = ({ part, whole, tenths }: Share) =>
    tenths === null ? DASH : `${decimal(tenths, point)}% (${part} ${of} ${whole})`;
  const time = (hours: number) => {
    const rest = hours % 24;
    const days = (hours - rest) / 24;
    if (days === 0) return `${rest} ${hour}`;
    return rest === 0 ? `${days} ${day}` : `${days} ${day} ${rest} ${hour}`;
  };
  return {
    share,
    values: (it: Measured) => [
      ...[String(it.submitted), String(it.closed), share(it.rejected)],
      ...[it.hours === null ? DASH : time(it.hours), share(it.onTime), share(it.reopened)],
    ],
    differences: (now: Measured, before: Measured) => {
      const count = (value: number) => signed(value, String(Math.abs(value)));
      const shares = (id: 'rejected' | 'onTime' | 'reopened') => {
        const size = less(now[id].tenths, before[id].tenths);
        if (size === null) return DASH;
        return signed(size, `${decimal(Math.abs(size), point)} ${points}`);
      };
      const hours = less(now.hours, before.hours);
      return [
        ...[count(now.submitted - before.submitted), count(now.closed - before.closed)],
        ...[shares('rejected'), hours === null ? DASH : signed(hours, time(Math.abs(hours)))],
        ...[shares('onTime'), shares('reopened')],
      ];
    },
  };
}

/* As CSV writes it, in both languages. */
const inCsv = (tenths: number | null) =>
  tenths === null ? '' : `${tenths < 0 ? '-' : ''}${decimal(Math.abs(tenths), ',')}`;
const csvValues = (it: Measured) => [
  ...[String(it.submitted), String(it.closed)],
  ...[String(it.rejected.part), inCsv(it.rejected.tenths), String(it.hours ?? '')],
  ...[String(it.onTime.part), inCsv(it.onTime.tenths)],
  ...[String(it.reopened.part), inCsv(it.reopened.tenths)],
];
function csvDifferences(now: Measured, before: Measured): string[] {
  const pair = (id: 'rejected' | 'onTime' | 'reopened') => [
    String(now[id].part - before[id].part),
    inCsv(less(now[id].tenths, before[id].tenths)),
  ];
  return [
    ...[String(now.submitted - before.submitted), String(now.closed - before.closed)],
    ...[...pair('rejected'), String(less(now.hours, before.hours) ?? '')],
    ...[...pair('onTime'), ...pair('reopened')],
  ];
}
const csvOverdue = ({ part, whole, tenths }: Share) => [String(whole), String(part), inCsv(tenths)];
const NOT_OF_A_PERIOD = ['', '', ''];

export interface Expected {
  /** Each metric with the selected period, the one before and the difference. */
  readonly figures: readonly (readonly string[])[];
  readonly overdue: string;
  /** The tables of districts and departments that no filter removes, in the order of the page. */
  readonly parts: readonly (readonly (readonly string[])[])[];
  /** The rows of the table in CSV. XLSX has the same as numbers. */
  readonly sheet: readonly (readonly string[])[];
}

/** With both filters only the selected period is known (O-2): the rest is left out. */
export function expectedFor(
  dataset: Dataset,
  id: PeriodId,
  filter: Filter,
  locale: Locale,
): Expected {
  const { name, figures: title } = PERIODS[id];
  const { metrics, shares, rows, sections, districts, departments } = WORDS[locale];
  const { share, values, differences } = writer(locale);
  const lateOf = (at: Filter): Share => {
    const [part, whole] = dataset.overdue(scopeOf(at));
    return { part, whole, tenths: whole === 0 ? null : nearest(part * 1000, whole) };
  };
  const { district, department } = filter;
  const now = measured(dataset.figures(title, scopeOf(filter)));
  const before =
    district && department
      ? undefined
      : measured(dataset.figures(dataset.before(name), scopeOf(filter)));
  const columns = [
    values(now),
    ...(before === undefined ? [] : [values(before), differences(now, before)]),
  ];
  const [figuresName, ...partNames] = sections;
  const lists = [
    ...(district ? [] : [{ heading: partNames[0], names: districts, kind: 'district' }]),
    ...(department ? [] : [{ heading: partNames[1], names: departments, kind: 'department' }]),
  ].map(({ heading, names, kind }) => ({
    heading,
    rows: Object.entries(names).map(([scope, shown]) => {
      const at: Filter = { ...filter, [kind]: scope };
      return {
        ...{ shown, late: lateOf(at) },
        own: measured(dataset.figures(title, scopeOf(at))),
      };
    }),
  }));
  return {
    figures: [...metrics, ...shares].map((metric, index) => [
      metric,
      ...columns.map((column) => column[index] ?? ''),
    ]),
    overdue: share(lateOf(filter)),
    parts: lists.map((list) =>
      list.rows.map(({ shown, own, late }) => [shown, ...values(own), share(late)]),
    ),
    sheet: [
      [figuresName, rows[0], ...csvValues(now), ...csvOverdue(lateOf(filter))],
      ...(before === undefined
        ? []
        : [
            [figuresName, rows[1], ...csvValues(before), ...NOT_OF_A_PERIOD],
            [figuresName, rows[2], ...csvDifferences(now, before), ...NOT_OF_A_PERIOD],
          ]),
      ...lists.flatMap(({ heading, rows: own }) =>
        own.map((row) => [heading, row.shown, ...csvValues(row.own), ...csvOverdue(row.late)]),
      ),
    ],
  };
}

/** The names of the columns of CSV and XLSX. */
export const COLUMNS: Record<Locale, string> = {
  en: 'Section;Name;Submitted;Resolved;Rejected;Rejected, %;Average resolution time, hours;Resolved on time;Resolved on time, %;Reopened;Reopened, %;Active now;Overdue now;Overdue now, %',
  uk: 'Розділ;Назва;Подано;Вирішено;Відхилено;Відхилено, %;Середній час вирішення, год;Вирішено вчасно;Вирішено вчасно, %;Повторно відкрито;Повторно відкрито, %;Активні зараз;Прострочені зараз;Прострочені зараз, %',
};
