import { randomUUID } from 'node:crypto';
import { EVENT_EXCHANGE, parseEvent, type DomainEvent } from '@msrp/contracts/events';
import { management } from '@msrp/test-kit';
import { photo } from 'media-service/test-files';
import type pg from 'pg';
import { THRESHOLD_EVENTS, VHOST } from '../../stack/env.ts';
import { analyticsRows } from './analytics.ts';
import { categoryIn, photoInCity, submitted } from './complaints.ts';
import type { OwnCity } from './own-city.ts';
import { created, event, type Place } from './statistics.ts';
import { expect } from './test.ts';
import type { Visitor } from './visitor.ts';

/** A check runs every 5 s in this stack. */
const PATIENCE = { timeout: 40_000 };
const MOST_MESSAGES = 1_000;

type Exceeded = Extract<DomainEvent, { type: 'threshold.exceeded.v1' }>;
/** The events of one city that left the service. They stay in the queue. */
export async function exceededIn(cityId: string): Promise<Exceeded[]> {
  const answer = await management('POST', `queues/${VHOST}/${THRESHOLD_EVENTS}/get`, {
    ...{ count: MOST_MESSAGES, ackmode: 'ack_requeue_true', encoding: 'auto' },
  });
  const messages = (await answer.json()) as { payload: string }[];
  if (messages.length === MOST_MESSAGES) throw new Error('There may be more messages');
  return messages
    .map(({ payload }) => parseEvent(JSON.parse(payload)))
    .filter((it): it is Exceeded => it.type === 'threshold.exceeded.v1')
    .filter(({ data }) => data.cityId === cityId);
}
/** The queues that get this event. */
export async function receiversOf(type: string): Promise<string[]> {
  const path = `exchanges/${VHOST}/${EVENT_EXCHANGE}/bindings/source`;
  const bindings = (await (await management('GET', path)).json()) as {
    readonly destination: string;
    readonly routing_key: string;
  }[];
  return bindings.filter((it) => it.routing_key === type).map((it) => it.destination);
}

export interface State extends pg.QueryResultRow {
  readonly city_id: string;
  readonly is_exceeded: boolean;
  readonly changed_at: Date;
}
export const stateOf = async (unitId: string) =>
  (await analyticsRows<State>('SELECT * FROM threshold_state WHERE unit_id = $1', [unitId]))[0];
/** The events that were written for a unit, sent or not, oldest first. */
export const writtenFor = (unitId: string) =>
  analyticsRows<{ id: string; payload: { thresholdPercent: number } }>(
    `SELECT id, payload FROM outbox WHERE payload->>'unitId' = $1 ORDER BY occurred_at`,
    [unitId],
  );
/** Waits for a check. It judges all cities from one moment, so it saw all that was applied before. */
export const untilState = (unitId: string, isExceeded: boolean) =>
  expect.poll(async () => (await stateOf(unitId))?.is_exceeded, PATIENCE).toBe(isExceeded);
export const untilWritten = (unitId: string, count: number) =>
  expect.poll(async () => (await writtenFor(unitId)).length, PATIENCE).toBe(count);
/** What was written for a city has left the service, each event once. */
export async function expectSent(cityId: string): Promise<void> {
  const written = await analyticsRows<{ id: string }>(
    `SELECT id FROM outbox WHERE payload->>'cityId' = $1`,
    [cityId],
  );
  const ids = written.map(({ id }) => id).sort();
  await expect
    .poll(async () => (await exceededIn(cityId)).map(({ eventId }) => eventId).sort(), PATIENCE)
    .toEqual(ids);
}

const TIMES = { slaStartedAt: '2026-01-10T09:00:00.000Z', dueAt: '2026-02-09T09:00:00.000Z' };
/** Complaints of one unit, as the queue brings them. */
export class UnitComplaints {
  private readonly ids: string[] = [];

  constructor(readonly place: Place & { readonly unitId: string }) {}

  add(count: number) {
    const ids = Array.from({ length: count }, () => randomUUID());
    this.ids.push(...ids);
    return ids.map((id) => created(this.place, id));
  }
  overdue(index: number) {
    const data = { ...this.at(index), version: 1, ...TIMES };
    return event('complaint.overdue.v1', '2026-02-09T09:00:01.000Z', data);
  }
  closed(index: number) {
    const closedAt = '2026-02-20T09:00:00.000Z';
    const data = { ...this.at(index), version: 2, resolutionNo: 1, ...TIMES, closedAt };
    return event('complaint.closed.v1', closedAt, data);
  }
  private at(index: number) {
    const complaintId = this.ids[index];
    if (!complaintId) throw new Error('No such complaint');
    return { ...this.place, complaintId };
  }
}

/** Submits a complaint in an own city, about the building of one of its districts. */
export async function reportIn(city: OwnCity, author: Visitor, category: string, index: number) {
  const mediaIds = [await photoInCity(author, city.id, await photo('png', 80, 60))];
  const categoryId = await categoryIn(author, city.id, category);
  const objectId = city.places[index]?.objectId ?? '';
  return (await submitted(author, { categoryId, mediaIds, objectId })).id;
}
