/* The events of the generated complaints, and `analytics-service` reading them. */
import { randomUUID } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import type { DomainEvent } from '@msrp/contracts/events';
import type pg from 'pg';
import { toChangeEvent } from '../../../services/complaint-service/src/application/change-event.ts';
import type { Built } from '../complaint-data.mjs';
import type { Amounts, HistoryState } from './judge.ts';
import type { SpeedSystem } from './system.ts';

const LONGEST_READING_MS = 5 * 60_000;
/** For what people did last, which arrives as events. */
const LONGEST_LIVE_MS = 60_000;
/** Low enough for the unit of the executor, so that the statistics have a unit above it. */
const THRESHOLD_PERCENT = 1;

export type StoredEvent = Pick<DomainEvent, 'type' | 'data'> & { readonly occurredAt: Date };

/** What complaint-service would have published about this complaint, in this order. */
export function eventsOf({ complaint, steps }: Pick<Built, 'complaint' | 'steps'>): StoredEvent[] {
  const { id: complaintId, cityId, districtId, categoryId, unitId } = complaint;
  const events: StoredEvent[] = steps.map((step, index) =>
    index === 0
      ? {
          type: 'complaint.created.v1',
          data: { complaintId, cityId, districtId, categoryId, unitId },
          occurredAt: complaint.createdAt,
        }
      : { ...toChangeEvent(step), occurredAt: step.log.createdAt },
  );
  if (!complaint.isPriority) return events;
  const { version, dueAt } = complaint;
  const times = { slaStartedAt: complaint.slaStartedAt.toISOString(), dueAt: dueAt.toISOString() };
  // A young complaint is made a priority before its deadline. Nothing happens in the future.
  const occurredAt = new Date(Math.min(dueAt.getTime(), Date.now()));
  const data = { complaintId, cityId, districtId, categoryId, unitId, version, ...times };
  return [...events, { type: 'complaint.overdue.v1', data, occurredAt }];
}

/** As already published, so they reach the statistics only by reading the history. */
export async function saveEvents(client: pg.Client, built: readonly Built[]): Promise<void> {
  const rows = built.flatMap(eventsOf).map(({ type, data, occurredAt }) => ({
    ...{ id: randomUUID(), type, payload: data, correlation_id: randomUUID() },
    ...{ occurred_at: occurredAt, published_at: occurredAt },
  }));
  await client.query(
    `INSERT INTO outbox (id, type, payload, correlation_id, occurred_at, published_at)
     SELECT id, type, payload, correlation_id, occurred_at, published_at
     FROM jsonb_populate_recordset(NULL::outbox, $1::jsonb)`,
    [JSON.stringify(rows)],
  );
}

export interface Reading {
  readonly wanted: Amounts;
  readonly found: Amounts;
  readonly history: HistoryState;
  /** From the start of the service until the history was read. */
  readonly seconds: number;
}
export interface Times {
  readonly readingMs?: number;
  readonly liveMs?: number;
  readonly pauseMs?: number;
}

/** Empties the statistics and waits until they know all complaints, or the time is over. */
export async function readHistory(
  system: Pick<SpeedSystem, 'scenario' | 'unit' | 'emptyStatistics'>,
  { readingMs = LONGEST_READING_MS, liveMs = LONGEST_LIVE_MS, pauseMs = 250 }: Times = {},
): Promise<Reading> {
  const { scenario, unit } = system;
  const threshold = `/admin/units/${unit.id}/overdue-threshold`;
  const change = { seenPercent: 20, percent: THRESHOLD_PERCENT };
  await scenario.root.visitor.do(200, 'PUT', threshold, change);
  const started = await system.emptyStatistics();
  const amounts = async (name: 'complaint' | 'analytics', query: string) => {
    const [found] = await scenario.sql<Amounts>(name, query);
    if (!found) throw new Error(`${name} has no amounts`);
    return found;
  };
  const inFacts = () =>
    amounts(
      'analytics',
      `SELECT (SELECT count(*)::int FROM complaint_fact WHERE state IS NOT NULL) AS complaints,
         (SELECT count(*)::int FROM complaint_closing) AS closings,
         (SELECT count(*)::int FROM complaint_fact
          WHERE is_overdue AND state IN ('OPEN', 'IN_PROGRESS')) AS overdue`,
    );
  const state = async (): Promise<HistoryState> => {
    const [row] = await scenario.sql<{ isRead: boolean; isComplete: boolean }>(
      'analytics',
      `SELECT last_read_at IS NOT NULL AS "isRead", completed_at IS NOT NULL AS "isComplete"
       FROM history_state`,
    );
    if (!row?.isRead) return 'not read';
    return row.isComplete ? 'complete' : 'incomplete';
  };
  let history = await state();
  while (history === 'not read' && performance.now() - started < readingMs) {
    await pause(pauseMs);
    history = await state();
  }
  const seconds = (performance.now() - started) / 1000;
  const wanted = await amounts(
    'complaint',
    `SELECT count(*)::int AS complaints,
       count(*) FILTER (WHERE status = 'CLOSED')::int AS closings,
       count(*) FILTER (WHERE is_priority AND status IN ('OPEN', 'IN_PROGRESS'))::int AS overdue
     FROM complaint`,
  );
  let found = await inFacts();
  const isAll = () =>
    found.complaints === wanted.complaints &&
    found.closings === wanted.closings &&
    found.overdue === wanted.overdue;
  const read = performance.now();
  while (history === 'complete' && !isAll() && performance.now() - read < liveMs) {
    await pause(pauseMs);
    found = await inFacts();
  }
  // The planner has to know the new tables, as in a system that has worked for a while.
  await scenario.sql('analytics', 'ANALYZE');
  return { wanted, found, history, seconds };
}
