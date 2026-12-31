import { formatShare, inOrder } from '@msrp/contracts/statistics';
import type { Locale } from '@msrp/i18n';
import { DIMENSIONS, METRICS, nameOf, NAMES, partValuesOf, rowsOf } from '../../parts.ts';
import { periodName } from '../../periods.ts';
import { reportOf, type ReportInput } from '../report.ts';

/** Some text, and what is said about it in a smaller size below. */
export interface Cell {
  readonly text: string;
  readonly note?: string;
}
export interface Table {
  readonly kind: 'table';
  readonly heading: string;
  readonly columns: readonly string[];
  /** In points. */
  readonly widths: readonly number[];
  /** The first cell names the row. */
  readonly rows: readonly (readonly Cell[])[];
}
export type Block =
  | { readonly kind: 'title' | 'text'; readonly text: string }
  /** Is not divided between pages. */
  | { readonly kind: 'section'; readonly heading: string; readonly value: Cell }
  | Table;

/** The report for a reader: the texts of the page from top to bottom, without anything of PDF. */
export interface ReportDocument {
  readonly title: string;
  readonly locale: Locale;
  readonly blocks: readonly Block[];
  /** Of what these figures are, and the number of the page, at the foot of each page. */
  readonly foot: string;
  readonly pageOf: (page: number, pages: number) => string;
}

const FIGURES_WIDTHS = [392, 130, 130, 130];
const PARTS_WIDTHS = [124, ...Array<number>(7).fill(94)];

function tablesOf({ summary, choice, locale, t }: ReportInput): Table[] {
  const { breakdown } = summary;
  if (!breakdown) return [];
  return NAMES.filter((dimension) => choice[dimension] === undefined).map((dimension) => {
    const { list, one, table } = DIMENSIONS[dimension];
    return {
      kind: 'table',
      heading: t(table),
      columns: [
        t(one),
        ...[...METRICS, 'overdue' as const].map((id) => t(`statistics.name.${id}`)),
      ],
      widths: PARTS_WIDTHS,
      rows: inOrder(breakdown[list], locale).map((part) =>
        [nameOf(t, dimension, part, locale), ...partValuesOf(part, locale)].map((text) => ({
          text,
        })),
      ),
    };
  });
}

export function documentOf(input: ReportInput): ReportDocument {
  const { summary, cityName, locale, t } = input;
  const { current, previous, overdueNow, period } = summary;
  if (!current || !previous || !overdueNow) throw new Error('There are no figures to export');
  // Everything around the tables is said as in the other files.
  const { title, facts, warnings, notes } = reportOf(input);
  const city = cityName?.[locale] ?? t('statistics.export.nameUnavailable');
  const text = (value: string): Block => ({ kind: 'text', text: value });
  const time = periodName(t, period.id, locale);
  const figures = rowsOf(current, previous, locale).map((row) => [
    { text: t(`statistics.name.${row.id}`), note: t(`statistics.about.${row.id}`) },
    ...[row.current, row.previous, row.difference].map((value) => ({ text: value })),
  ]);
  return {
    title: `${title} — ${city}, ${time}`,
    locale,
    blocks: [
      { kind: 'title', text: title },
      ...facts.map((fact) => text(fact.join(': '))),
      ...warnings.map(text),
      {
        kind: 'table',
        heading: t('statistics.figures'),
        columns: (['metric', 'current', 'previous', 'difference'] as const).map((column) =>
          t(`statistics.${column}`),
        ),
        widths: FIGURES_WIDTHS,
        rows: figures,
      },
      {
        kind: 'section',
        heading: t('statistics.name.overdue'),
        value: {
          text: formatShare({ part: overdueNow.overdue, whole: overdueNow.active }, locale),
          note: t('statistics.about.overdue'),
        },
      },
      ...notes.map(text),
      ...tablesOf(input),
    ],
    foot: `${city} · ${time}`,
    pageOf: (page, pages) => t('statistics.export.page', { page, pages }),
  };
}
