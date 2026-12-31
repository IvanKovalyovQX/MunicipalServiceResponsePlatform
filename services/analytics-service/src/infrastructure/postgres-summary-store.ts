import type pg from 'pg';
import type { CityFacts, SummaryStore } from '../application/summary.ts';
import type { Period } from '../domain/periods.ts';

type Range = Pick<Period, 'start' | 'end'>;

/** Parameters of the statement: where a range begins, and the first moment after it. */
type Borders = readonly [start: string, end: string];
const CURRENT: Borders = ['$2', '$3'];
const PREVIOUS: Borders = ['$4', '$5'];

const inRange = (column: string, [start, end]: Borders) =>
  `${column} >= ${start} AND ${column} < ${end}`;

const COUNTS = ['submitted', 'closed', 'rejected', 'onTime', 'reopened', 'resolutionMs'] as const;
const NOW = ['active', 'overdue'] as const;
type Column = (typeof COUNTS)[number] | (typeof NOW)[number];
/** The columns of one source for a period. Those that it does not count are 0. */
type Counted = Partial<Record<Column, string>>;

const quoted = (name: string) => `"${name}"`;
const columnsOf = (counted: Counted, period: string) =>
  COUNTS.map((name) => `${counted[name] ?? '0'} AS ${quoted(period + name)}`);

/** One row for each pair of a district and a unit that this source names. */
const source = (from: string, place: string, counted: (borders: Borders) => Counted) => `
  SELECT ${place},
    ${[
      ...columnsOf(counted(CURRENT), 'current.'),
      ...columnsOf(counted(PREVIOUS), 'previous.'),
      ...NOW.map((name) => `${counted(CURRENT)[name] ?? '0'} AS ${quoted(name)}`),
    ].join(', ')}
  FROM ${from} GROUP BY 1, 2`;

const count = (...conditions: string[]) => `count(*) FILTER (WHERE ${conditions.join(' AND ')})`;

/** Every metric has its own district and unit (spec 4.2). */
const SOURCES = [
  source(
    'complaint_fact WHERE city_id = $1 AND submitted_at IS NOT NULL',
    'first_district_id AS district, first_unit_id AS unit',
    (borders) => ({ submitted: count(inRange('submitted_at', borders)) }),
  ),
  source(
    'complaint_fact WHERE city_id = $1 AND rejected_at IS NOT NULL',
    'rejected_district_id, rejected_unit_id',
    (borders) => ({ rejected: count(inRange('rejected_at', borders)) }),
  ),
  source('complaint_fact WHERE city_id = $1 AND state IS NOT NULL', 'district_id, unit_id', () => ({
    active: count(`state IN ('OPEN', 'IN_PROGRESS')`),
    overdue: count(`state IN ('OPEN', 'IN_PROGRESS')`, 'is_overdue'),
  })),
  // A closing without its times is known only from the reopening after it, and is not counted
  // (A-7 of stage2-city-statistics).
  source(
    `complaint_closing closing JOIN complaint_fact USING (complaint_id)
     WHERE city_id = $1 AND sla_started_at IS NOT NULL AND due_at IS NOT NULL`,
    'closing.district_id, closing.unit_id',
    (borders) => {
      const closed = inRange('closed_at', borders);
      return {
        closed: count(closed),
        onTime: count(closed, 'closed_at < due_at'),
        reopened: count(closed, 'reopened_at IS NOT NULL'),
        // Times have whole milliseconds.
        resolutionMs: `coalesce(sum(extract(epoch FROM closed_at - sla_started_at) * 1000)
          FILTER (WHERE ${closed}), 0)`,
      };
    },
  ),
];

const summed = (names: readonly string[], period = '') =>
  names.map((name) => `'${name}', sum(${quoted(period + name)})`).join(', ');

/** One statement, so that all figures are of one moment. */
const SUMMARY = `
  SELECT history.last_read_at AS "lastReadAt", history.completed_at AS "completedAt",
    (SELECT min(submitted_at) FROM complaint_fact WHERE city_id = $1) AS "firstSubmittedAt",
    (SELECT coalesce(jsonb_agg(pair), '[]') FROM (
       SELECT jsonb_build_object('districtId', district, 'unitId', unit,
         'current', jsonb_build_object(${summed(COUNTS, 'current.')}),
         'previous', jsonb_build_object(${summed(COUNTS, 'previous.')}),
         ${summed(NOW)}) AS pair
       FROM (${SOURCES.join(' UNION ALL ')}) sources GROUP BY district, unit) pairs) AS pairs
  FROM history_state history`;

export class PostgresSummaryStore implements SummaryStore {
  constructor(private readonly pool: pg.Pool) {}

  async read(cityId: string, current: Range, previous: Range): Promise<CityFacts> {
    const { rows } = await this.pool.query<CityFacts>(SUMMARY, [
      ...[cityId, current.start, current.end, previous.start, previous.end],
    ]);
    const [row] = rows;
    if (!row) throw new Error('The database gave no figures');
    return row;
  }
}
