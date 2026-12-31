import { parseEvent } from '@msrp/contracts/events';
import { randomUUID } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import {
  applyEvent,
  isComplaintEvent,
  type Facts,
} from '../../../services/analytics-service/src/domain/complaint-facts.ts';
import { impossibleTime } from '../../../services/analytics-service/src/domain/event-times.ts';
import { build, type Wish } from '../complaint-data.mjs';
import { eventsOf, readHistory, saveEvents } from './history.ts';
import type { Amounts } from './judge.ts';

const DAY = 86_400_000;
const place = {
  ...{ city: { id: randomUUID(), timezone: 'Europe/Kyiv' }, districtId: randomUUID() },
  ...{ objectId: randomUUID(), snapshot: { type: 'BUILDING' } },
};
const made = (status: Wish['status'], isPriority = false, days = 100, unitId?: null) => {
  const wish = { number: 1, authorId: randomUUID(), category: { id: randomUUID() }, place, status };
  const createdAt = Date.now() - days * DAY;
  const built = build({
    ...{ ...wish, createdAt, isOverdue: isPriority },
    ...(unitId === null && { unitId }),
  });
  return { ...built, complaint: { ...built.complaint, isPriority } };
};
/** As analytics-service reads them, in the form that they have in the history. */
function factsOf(built: ReturnType<typeof made>): Facts {
  let facts: Facts | undefined;
  for (const { type, data, occurredAt } of eventsOf(built)) {
    const ids = { eventId: randomUUID(), correlationId: randomUUID() };
    const stored: unknown = JSON.parse(JSON.stringify({ ...ids, type, data, occurredAt }));
    const event = parseEvent(stored);
    if (!isComplaintEvent(event)) throw new Error('not about a complaint');
    expect(impossibleTime(event)).toBeNull();
    expect(occurredAt.getTime()).toBeLessThanOrEqual(Date.now());
    facts = applyEvent(facts, event);
  }
  if (!facts) throw new Error('no event');
  return facts;
}

describe('stage2-speed AC-01 NFR-04: the events of a generated complaint', () => {
  test.each([
    ['waiting', made('OPEN'), 1],
    ['waiting without a department', made('OPEN', false, 100, null), 1],
    ['in progress', made('IN_PROGRESS'), 2],
    ['rejected', made('REJECTED'), 2],
    ['resolved', made('CLOSED'), 3],
    ['waiting, overdue', made('OPEN', true), 2],
    ['in progress, overdue', made('IN_PROGRESS', true), 3],
    ['made a priority before its deadline', made('OPEN', true, 3), 2],
  ])('%s: the facts are those of the complaint', (_, built, count) => {
    const { complaint } = built;
    expect(eventsOf(built)).toHaveLength(count);
    const { complaint: fact, closings } = factsOf(built);
    expect(fact).toMatchObject({
      ...{ complaintId: complaint.id, cityId: complaint.cityId, state: complaint.status },
      ...{ submittedAt: complaint.createdAt, isOverdue: complaint.isPriority },
      ...{ unitId: complaint.unitId, districtId: complaint.districtId },
      ...{ firstUnitId: complaint.unitId, firstDistrictId: complaint.districtId },
      stateVersion: complaint.version,
    });
    const rejection = built.steps.at(-1)?.log;
    expect(fact.rejectedAt).toEqual(complaint.status === 'REJECTED' ? rejection?.createdAt : null);
    const { slaStartedAt, dueAt, closedAt, unitId, districtId } = complaint;
    const closing = { resolutionNo: 1, slaStartedAt, dueAt, closedAt, unitId, districtId };
    expect(closings).toEqual(
      complaint.status === 'CLOSED'
        ? [{ ...closing, complaintId: complaint.id, reopenedAt: null }]
        : [],
    );
  });
});

test('stage2-speed AC-01 the events are stored as published, so that nothing sends them during the run', async () => {
  const queries: unknown[][] = [];
  const query = (_text: string, values: unknown[]) => Promise.resolve(queries.push(values));
  const built = [made('CLOSED'), made('OPEN', true)];
  await saveEvents({ query } as unknown as Parameters<typeof saveEvents>[0], built);
  const rows = JSON.parse(String(queries[0]?.[0])) as Record<string, unknown>[];
  expect(rows).toHaveLength(5);
  for (const row of rows) {
    expect(row.occurred_at).toEqual(expect.any(String));
    expect(row.published_at).toBe(row.occurred_at);
  }
});

describe('stage2-speed AC-02 NFR-04: waiting until the statistics know everything', () => {
  const all: Amounts = { complaints: 100_004, closings: 40_000, overdue: 500 };
  const times = { readingMs: 40, liveMs: 40, pauseMs: 1 };
  interface Answers {
    readonly found?: (turn: number) => Amounts;
    readonly state?: (turn: number) => { isRead: boolean; isComplete: boolean };
  }
  function system({ found = () => all, state }: Answers) {
    const done: string[] = [];
    let [reads, counts] = [0, 0];
    const known = state ?? (() => ({ isRead: true, isComplete: true }));
    const sql = (name: string, query: string) => {
      if (query === 'ANALYZE') return Promise.resolve([]);
      if (name === 'complaint') return Promise.resolve([all]);
      return Promise.resolve([query.includes('history_state') ? known(++reads) : found(++counts)]);
    };
    const visitor = {
      do: (_status: number, _method: string, path: string, body: object) => {
        done.push(`${path} ${JSON.stringify(body)}`);
        return Promise.resolve();
      },
    };
    const emptyStatistics = () => {
      done.push('emptied');
      return Promise.resolve(performance.now());
    };
    const it = { scenario: { sql, root: { visitor } }, unit: { id: 'unit' }, emptyStatistics };
    return { done, it: it as unknown as Parameters<typeof readHistory>[0] };
  }

  test('the threshold is set before the statistics start anew, and the last events are awaited', async () => {
    const { it, done } = system({
      state: (turn) => ({ isRead: turn > 2, isComplete: turn > 2 }),
      found: (turn) => (turn > 2 ? all : { ...all, complaints: 100_000 }),
    });
    const { wanted, found, history } = await readHistory(it, times);
    expect(done).toEqual([
      '/admin/units/unit/overdue-threshold {"seenPercent":20,"percent":1}',
      'emptied',
    ]);
    expect({ wanted, found, history }).toEqual({ wanted: all, found: all, history: 'complete' });
  });

  test('a history that is never read, refused events and missing facts are told', async () => {
    const never = system({ state: () => ({ isRead: false, isComplete: false }) });
    expect((await readHistory(never.it, times)).history).toBe('not read');
    const refused = system({ state: () => ({ isRead: true, isComplete: false }) });
    expect((await readHistory(refused.it, times)).history).toBe('incomplete');
    const less = system({ found: () => ({ ...all, closings: 39_999 }) });
    expect((await readHistory(less.it, times)).found.closings).toBe(39_999);
  });
});
