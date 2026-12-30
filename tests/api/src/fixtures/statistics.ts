import { randomUUID } from 'node:crypto';
import { ANALYTICS_COMPLAINTS_QUEUE } from '@msrp/contracts/events';
import { management } from '@msrp/test-kit';
import { COMPLAINTS, EVENTS } from 'analytics-service/test-dataset';
import { innerUrl, VHOST } from '../../stack/env.ts';
import { analyticsRows } from './analytics.ts';
import { contentOf, send } from './complaints.ts';
import { evidence, placeOf, send as act, unitNamed, type Member } from './staff-work.ts';
import { expect } from './test.ts';
import type { Visitor } from './visitor.ts';

const { name: QUEUE, deadLetterName: DEAD } = ANALYTICS_COMPLAINTS_QUEUE;
export { DEAD };

/** The broker counts now and then, not at each message. */
export const waiting = async (queue = QUEUE) => {
  const answer = await management('GET', `queues/${VHOST}/${queue}`);
  return ((await answer.json()) as { messages?: number }).messages ?? 0;
};
/** To the queue of the statistics only, so that no other service reads it. */
export const publish = (message: object) =>
  management('POST', `exchanges/${VHOST}/amq.default/publish`, {
    ...{ routing_key: QUEUE, payload: JSON.stringify(message), payload_encoding: 'string' },
    properties: { delivery_mode: 2 },
  });

/** Takes this one message out of the refused ones. Fails when another one is the first. */
export async function removeRefused(message: object): Promise<void> {
  const first = async (ackmode: string) => {
    const body = { count: 1, ackmode, encoding: 'auto' };
    const answer = await management('POST', `queues/${VHOST}/${DEAD}/get`, body);
    return ((await answer.json()) as { payload: string }[])[0]?.payload;
  };
  await expect
    .poll(() => first('ack_requeue_true'), { timeout: 30_000 })
    .toBe(JSON.stringify(message));
  await first('ack_requeue_false');
}

/** Moves the clock of analytics-service, which keeps running. `null` resets it. */
export async function setClock(now: string | null): Promise<void> {
  const answer = await fetch(innerUrl('analyticsClock'), {
    ...{ method: 'POST', body: JSON.stringify({ now }) },
  });
  expect(answer.status).toBe(200);
}

const [CITY_A_OF_DATASET] = COMPLAINTS.map(({ city_id }) => city_id);
const IDS = /\b(?:a0|cc|e0)000000-0000-4000-8000-[\da-f]{12}\b/g;

/**
 * Sends the events of the dataset for own cities. Complaints and events get new IDs, because an
 * event that was applied once is dropped the next time. Returns the IDs of the complaints.
 */
export async function loadDataset(cities: { a: string; b: string; c: string }) {
  const ids = new Map<string, string>();
  const newId = (id: string) => {
    const known = ids.get(id);
    if (known) return known;
    const made = !id.startsWith('a')
      ? randomUUID()
      : id === CITY_A_OF_DATASET
        ? cities.a
        : cities.b;
    ids.set(id, made);
    return made;
  };
  const events = JSON.parse(JSON.stringify(EVENTS).replaceAll(IDS, newId)) as typeof EVENTS;
  const reopened = events.find(({ type }) => type === 'complaint.reopened.v1');
  if (!reopened) throw new Error('No reopening');
  // The only thing known about this complaint is that it was reopened.
  const alone = {
    ...{ ...reopened, eventId: randomUUID(), occurredAt: '2026-01-20T10:00:00.000Z' },
    data: {
      ...{ ...reopened.data, complaintId: randomUUID(), cityId: cities.c },
      ...{ closedAt: '2026-01-15T10:00:00.000Z', slaStartedAt: '2026-01-20T10:00:00.000Z' },
      dueAt: '2026-02-20T10:00:00.000Z',
    },
  };
  const all = [...events, alone];
  for (const event of all) await publish(event);
  const sent = all.map(({ eventId }) => eventId);
  const applied = async () => {
    const text = 'SELECT count(*)::int AS n FROM processed_event WHERE event_id = ANY ($1)';
    return (await analyticsRows<{ n: number }>(text, [sent]))[0]?.n;
  };
  await expect.poll(applied, { timeout: 60_000 }).toBe(sent.length);
  return [...new Set(all.map(({ data }) => data.complaintId))];
}

/** 100,000 complaints and 80,000 closings over 2025 and 2026. */
export async function fillCity(cityId: string): Promise<void> {
  await analyticsRows(
    `INSERT INTO complaint_fact (complaint_id, city_id, submitted_at, first_district_id,
       first_unit_id, first_unit_version, state, unit_id, district_id, state_version,
       place_version, reopened_version, is_overdue)
     SELECT gen_random_uuid(), $1, timestamptz '2025-01-01T00:00Z' + n * interval '1 day' * 0.00725,
       $2, $3, 1, CASE WHEN n % 5 = 0 THEN 'OPEN' ELSE 'CLOSED' END, $3, $2, 3, 1, 1, false
     FROM generate_series(1, 100000) n`,
    [cityId, randomUUID(), randomUUID()],
  );
  await analyticsRows(
    `INSERT INTO complaint_closing (complaint_id, resolution_no, sla_started_at, due_at, closed_at,
       unit_id, district_id)
     SELECT complaint_id, 1, submitted_at, submitted_at + interval '30 days',
       submitted_at + interval '4 days', unit_id, district_id
     FROM complaint_fact WHERE city_id = $1 AND state = 'CLOSED'`,
    [cityId],
  );
  for (const table of ['complaint_fact', 'complaint_closing']) {
    await analyticsRows(`ANALYZE ${table}`);
  }
}
export async function emptyCity(cityId: string): Promise<void> {
  const own = 'SELECT complaint_id FROM complaint_fact WHERE city_id = $1';
  await analyticsRows(`DELETE FROM complaint_closing WHERE complaint_id IN (${own})`, [cityId]);
  await analyticsRows('DELETE FROM complaint_fact WHERE city_id = $1', [cityId]);
}

/** Submits and closes one complaint. Returns the statuses of the answers. */
export async function submitAndClose(author: Visitor, executor: Member, comment: string) {
  const place = await placeOf(await unitNamed('Road'));
  const sent = await send(author, await contentOf(author, place));
  const { id } = (await sent.json()) as { id: string };
  const taken = await act(executor, id, 'take', { version: 1 });
  const evidenceMediaIds = [await evidence(executor)];
  const closed = await act(executor, id, 'close', { version: 2, evidenceMediaIds, comment });
  return { id, statuses: [sent.status(), taken.status(), closed.status()] };
}
