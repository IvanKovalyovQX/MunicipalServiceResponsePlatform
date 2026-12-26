import { randomUUID } from 'node:crypto';
import { expect, vi } from 'vitest';
import { ROAD, SETTINGS, SNAPSHOT } from '../../src/domain/fixtures.ts';
import { submitComplaint } from '../../src/domain/submit.ts';
import { insertComplaint, insertLog } from '../../src/infrastructure/complaint-rows.ts';
import { inTransaction } from '../../src/infrastructure/database.ts';
import {
  CITY_A,
  DISTRICT,
  K,
  O1,
  resident,
  TEXT,
  UNIT,
  type Client,
  type Harness,
  type Trace,
} from './harness.ts';

const DAY = 86_400_000;
export const MARKED = 'complaints became a priority';

/** Submitted at another time, with a photo, through the routes. */
export async function submittedAt(
  h: Harness,
  client: Client,
  time: string | Date,
  over: { readonly author?: ReturnType<typeof resident>; readonly categoryId?: string } = {},
): Promise<string> {
  const { author = resident(), ...content } = over;
  h.clock.set(time);
  try {
    return await h.complaint(client, author, content);
  } finally {
    h.clock.set(null);
  }
}
/** Its deadline passed about six days ago. */
export const overdue = (
  h: Harness,
  client: Client,
  over?: Parameters<typeof submittedAt>[3],
): Promise<string> => submittedAt(h, client, new Date(Date.now() - 20 * DAY), over);

/** Many overdue complaints, straight into the database and without files, the earliest first. */
export async function seedOverdue(h: Harness, count: number): Promise<string[]> {
  const ids: string[] = [];
  await inTransaction(h.pool, async (client) => {
    for (let index = 0; index < count; index++) {
      const authorId = randomUUID();
      const { rows } = await client.query<{ number: number }>(
        `SELECT nextval('complaint_number')::int AS number`,
      );
      const createdAt = new Date(Date.now() - 20 * DAY + index * 1000);
      const { complaint, log } = submitComplaint(
        {
          ...{ id: randomUUID(), number: rows[0]?.number ?? 0, authorId },
          city: { id: CITY_A, timezone: 'Europe/Kyiv' },
          ...{ districtId: DISTRICT, object: { id: O1, snapshot: SNAPSHOT } },
          category: { id: K, name: ROAD, isEnabled: true },
          ...{ unitId: UNIT, description: TEXT, submittedToday: 0 },
          media: [{ id: randomUUID(), ownerId: authorId, type: 'PHOTO', status: 'READY' }],
        },
        SETTINGS,
        { now: () => createdAt },
      );
      await insertComplaint(client, complaint);
      await insertLog(client, log);
      ids.push(complaint.id);
    }
  });
  return ids;
}

/** Resolves when the database shows that `wanted` connections wait for a lock. */
export const untilWaiting = (h: Harness, wanted: number) =>
  vi.waitUntil(
    async () => {
      const [row] = await h.rows<{ n: number }>(
        `SELECT count(*)::int AS n FROM pg_stat_activity
         WHERE datname = current_database() AND wait_event_type = 'Lock'`,
      );
      return row?.n === wanted;
    },
    { timeout: 20_000, interval: 5 },
  );

/**
 * Stops whoever writes a log entry of one action, inside its transaction and holding its rows,
 * until it is opened. It also keeps which transaction wrote each `overdue` entry.
 */
export async function installGate(h: Harness): Promise<void> {
  await h.rows('CREATE TABLE seen (transaction text NOT NULL)');
  await h.rows(`CREATE FUNCTION gate() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    PERFORM pg_advisory_xact_lock_shared(hashtext(NEW.action));
    IF NEW.action = 'overdue' THEN INSERT INTO seen VALUES (pg_current_xact_id()::text); END IF;
    RETURN NEW; END $$`);
  await h.rows(`CREATE TRIGGER gate BEFORE INSERT ON complaint_log
    FOR EACH ROW EXECUTE FUNCTION gate()`);
}
/** Open it within five seconds: a longer statement is refused. */
export async function closeGate(h: Harness, action = 'overdue'): Promise<() => Promise<void>> {
  const client = await h.pool.connect();
  await client.query('SELECT pg_advisory_lock(hashtext($1))', [action]);
  let isOpen = false;
  return async () => {
    if (isOpen) return;
    isOpen = true;
    await client.query('SELECT pg_advisory_unlock(hashtext($1))', [action]);
    client.release();
  };
}

const entriesOf = ({ log }: Trace) => log.filter(({ action }) => action === 'overdue');
const eventsOf = ({ events }: Trace) =>
  events.filter(({ type }) => type === 'complaint.overdue.v1');

/** How often it was marked, by its flag, its history and its events. */
export async function marks(h: Harness, id: string) {
  const trace = await h.trace(id);
  const { is_priority: flag } = trace.complaint;
  return { flag, entries: entriesOf(trace).length, events: eventsOf(trace).length };
}
export const NEVER = { flag: false, entries: 0, events: 0 };
export const ONCE = { flag: true, entries: 1, events: 1 };

/** All complaints, by how they were marked. */
export const tally = async (h: Harness): Promise<Record<string, number>> => {
  const rows = await h.rows<{ marks: string; n: number }>(
    `SELECT concat_ws(' ', is_priority,
         (SELECT count(*) FROM complaint_log l WHERE l.complaint_id = c.id AND action = 'overdue'),
         (SELECT count(*) FROM outbox o WHERE o.type = 'complaint.overdue.v1'
            AND o.payload->>'complaintId' = c.id::text)) AS marks, count(*)::int AS n
     FROM complaint c GROUP BY 1`,
  );
  return Object.fromEntries(rows.map(({ marks: name, n }) => [name, n]));
};
/** Names in `tally`. */
export const [ALL_ONCE, UNTOUCHED] = ['t 1 1', 'f 0 0'];

/** Marked once by a run at `time`, and nothing else has changed. */
export async function expectMarkedAt(h: Harness, id: string, before: Trace, time: string | Date) {
  const after = await h.trace(id);
  expect(after.complaint).toEqual({ ...before.complaint, is_priority: true });
  const { status } = before.complaint as { status: string };
  expect(after.log).toEqual([
    ...before.log,
    {
      ...{ action: 'overdue', actor_type: 'SYSTEM', actor_id: null, payload: {} },
      ...{ from_status: status, to_status: status },
    },
  ]);
  expect(after.events).toHaveLength(before.events.length + 1);
  expect(eventsOf(after)).toHaveLength(eventsOf(before).length + 1);
  expect(after.files).toEqual(before.files);
  const times = await h.rows<{ time: Date }>(
    `(SELECT created_at AS time FROM complaint_log
        WHERE complaint_id = $1::uuid AND action = 'overdue' ORDER BY id DESC LIMIT 1)
     UNION ALL (SELECT occurred_at FROM outbox WHERE type = 'complaint.overdue.v1'
        AND payload->>'complaintId' = $1::text ORDER BY occurred_at DESC LIMIT 1)`,
    [id],
  );
  expect(times.map((row) => row.time)).toEqual([new Date(time), new Date(time)]);
}

/** The log of the service in this process. */
export function watchLog() {
  const lines: string[] = [];
  const keep = (line: string) => void lines.push(line);
  const spies = [
    vi.spyOn(console, 'log').mockImplementation(keep),
    vi.spyOn(console, 'error').mockImplementation(keep),
  ];
  return {
    text: () => lines.join('\n'),
    take: () => lines.splice(0).map((line) => JSON.parse(line) as Record<string, unknown>),
    stop: () => spies.forEach((spy) => spy.mockRestore()),
  };
}
