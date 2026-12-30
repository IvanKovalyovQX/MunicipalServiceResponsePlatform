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

const ofComplaints = (borders: Borders) => `jsonb_build_object(
  'submitted', count(*) FILTER (WHERE ${inRange('submitted_at', borders)}),
  'rejected', count(*) FILTER (WHERE ${inRange('rejected_at', borders)}))`;

const ofClosings = (borders: Borders) => {
  const closed = inRange('closed_at', borders);
  return `jsonb_build_object(
    'closed', count(*) FILTER (WHERE ${closed}),
    'onTime', count(*) FILTER (WHERE ${closed} AND closed_at < due_at),
    'reopened', count(*) FILTER (WHERE ${closed} AND reopened_at IS NOT NULL),
    'resolutionSeconds', round(coalesce(
      sum(extract(epoch FROM closed_at - sla_started_at)) FILTER (WHERE ${closed}), 0)))`;
};

/**
 * One statement, so that all figures are of one moment. A closing without its times is known only
 * from the reopening after it, and is not counted (A-7).
 */
const SUMMARY = `
  SELECT history.last_read_at AS "lastReadAt", history.completed_at AS "completedAt",
    complaints.first AS "firstSubmittedAt", complaints.overdue AS "overdueNow",
    complaints.current || closings.current AS current,
    complaints.previous || closings.previous AS previous
  FROM history_state history,
    (SELECT min(submitted_at) AS first,
       jsonb_build_object(
         'active', count(*) FILTER (WHERE state IN ('OPEN', 'IN_PROGRESS')),
         'overdue', count(*) FILTER (WHERE state IN ('OPEN', 'IN_PROGRESS') AND is_overdue)
       ) AS overdue,
       ${ofComplaints(CURRENT)} AS current, ${ofComplaints(PREVIOUS)} AS previous
     FROM complaint_fact WHERE city_id = $1) complaints,
    (SELECT ${ofClosings(CURRENT)} AS current, ${ofClosings(PREVIOUS)} AS previous
     FROM complaint_closing JOIN complaint_fact USING (complaint_id)
     WHERE city_id = $1 AND sla_started_at IS NOT NULL AND due_at IS NOT NULL) closings`;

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
