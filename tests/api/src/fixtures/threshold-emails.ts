import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { NOTIFICATION_THRESHOLDS_QUEUE } from '@msrp/contracts/events';
import type { CityUnits } from '@msrp/contracts/internal';
import { management } from '@msrp/test-kit';
import type pg from 'pg';
import { innerUrl, LOGS, stackEnv, VHOST } from '../../stack/env.ts';
import { analyticsRows } from './analytics.ts';
import { query } from './complaints.ts';
import { emailsTo, isAlert } from './mail.ts';
import { approvedAccount, setFirstPassword, type NewRequest } from './people.ts';
import { remember } from './secrets.ts';
import { expect } from './test.ts';
import type { Visitor } from './visitor.ts';

/** Another test stops every check of the thresholds for a while. */
export const PATIENCE = { timeout: 90_000 };

export interface Person {
  readonly id: string;
  readonly email: string;
  readonly name: string;
}
/** An approved member of staff. Without a password the address is not proven. */
export async function person(
  root: Visitor,
  request: NewRequest,
  { hasPassword = true } = {},
): Promise<Person> {
  const name = `Zorian Test-${randomBytes(5).toString('hex')}`;
  const { id, email } = await approvedAccount(root, { ...request, name });
  remember('staff name', name);
  remember('staff ID', id);
  if (hasPassword) await setFirstPassword(email);
  return { id, email, name };
}

/** The emails about units, newest first. Others to the same address are not counted. */
export const alertsTo = async ({ email }: Person, unit = '') =>
  (await emailsTo(email)).filter((it) => isAlert(it) && it.Subject.endsWith(unit));
/** Waits until exactly `count` of them have arrived. */
export async function untilAlerts(to: Person, count: number, unit = '') {
  await expect.poll(async () => (await alertsTo(to, unit)).length, PATIENCE).toBe(count);
  return alertsTo(to, unit);
}

const ask = (service: 'identity' | 'catalog', path: string, token: string) =>
  fetch(`${innerUrl(service)}/internal/cities/${path}`, {
    headers: { 'x-msrp-service-token': token },
  });
export const askControllers = (path: string) =>
  ask('identity', path, process.env.IDENTITY_NOTIFICATION_TOKEN ?? '');
export async function unitsFor(cityId: string): Promise<CityUnits['items']> {
  const answer = await ask('catalog', `${cityId}/units`, stackEnv().CATALOG_NOTIFICATION_TOKEN);
  expect(answer.status).toBe(200);
  return ((await answer.json()) as CityUnits).items;
}

const rows = <T extends pg.QueryResultRow>(text: string, values: unknown[]) =>
  query<T>(stackEnv().NOTIFICATION_DATABASE_URL, text, values);
export interface Waiting extends pg.QueryResultRow {
  readonly event_id: string;
  readonly staff_id: string | null;
  readonly status: string;
  readonly last_error_code: string | null;
}
export const noticesOf = (cityId: string) =>
  rows<{ event_id: string; unit_id: string; status: string }>(
    'SELECT * FROM threshold_notice WHERE city_id = $1 ORDER BY created_at',
    [cityId],
  );
export const deliveriesOf = (eventId: string) =>
  rows<Waiting>('SELECT * FROM threshold_delivery WHERE event_id = $1', [eventId]);
/** The recipients are written together with this state, so nothing is still to come. */
export const untilExpanded = (cityId: string, eventId: string) =>
  expect
    .poll(async () => (await noticesOf(cityId)).find((it) => it.event_id === eventId)?.status, {
      ...PATIENCE,
    })
    .toBe('EXPANDED');

export interface Alert {
  readonly eventId: string;
  readonly cityId: string;
  readonly unitId: string;
}
/** To the queue of the emails only: another queue counts what comes through the exchange. */
export async function publishAlert({ eventId, cityId, unitId }: Alert): Promise<void> {
  const data = { cityId, unitId, districtId: randomUUID(), departmentId: randomUUID() };
  const message = {
    ...{ eventId, correlationId: randomUUID(), type: 'threshold.exceeded.v1' },
    occurredAt: new Date().toISOString(),
    data: { ...data, active: 4, overdue: 1, thresholdPercent: 20 },
  };
  const answer = await management('POST', `exchanges/${VHOST}/amq.default/publish`, {
    ...{ routing_key: NOTIFICATION_THRESHOLDS_QUEUE.name, payload: JSON.stringify(message) },
    ...{ payload_encoding: 'string', properties: { delivery_mode: 2 } },
  });
  expect(await answer.json()).toEqual({ routed: true });
}

/** The events that the statistics wrote for a city, oldest first. */
export const eventsOf = async (cityId: string) =>
  (
    await analyticsRows<{ id: string; unit: string }>(
      `SELECT id, payload->>'unitId' AS unit FROM outbox
       WHERE payload->>'cityId' = $1 ORDER BY occurred_at`,
      [cityId],
    )
  ).map(({ id, unit }) => ({ eventId: id, cityId, unitId: unit }));

/** The lines of `notification-service` about these emails. Each is JSON. */
export const linesAbout = (eventId: string) =>
  readFileSync(new URL('notification-service.log', LOGS), 'utf8')
    .split('\n')
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line) as Record<string, unknown>)
    .filter((line) => line.eventId === eventId);
