import { randomUUID } from 'node:crypto';
import type { CategoryPage, SubmitComplaint, SubmittedComplaint } from '@msrp/contracts';
import type { DomainEvent } from '@msrp/contracts/events';
import { management } from '@msrp/test-kit';
import { ComplaintFixture } from 'complaint-service/test-fixture';
import pg from 'pg';
import { COMPLAINT_EVENTS, stackEnv, url, VHOST } from '../../stack/env.ts';
import { accountId, processed, sendForm, sentFile } from './media.ts';
import { CITY_A } from './people.ts';
import { remember } from './secrets.ts';
import type { Visitor } from './visitor.ts';

export const MARKER = 'MARKER-4471';
export const TEXT = `Яма біля під'їзду, ${MARKER}`;
remember('complaint text', MARKER);

export const query = async <T extends pg.QueryResultRow>(
  database: string,
  text: string,
  values: unknown[],
) => {
  const client = new pg.Client({ connectionString: database });
  await client.connect();
  try {
    return (await client.query<T>(text, values)).rows;
  } finally {
    await client.end();
  }
};
/** Reads the database of the test stack, to prove what an answer cannot show. */
export const complaintRows = <T extends pg.QueryResultRow = Record<string, unknown>>(
  text: string,
  values: unknown[] = [],
) => query<T>(stackEnv().COMPLAINT_DATABASE_URL, text, values);

/** The first buildings of a city are for `objectNo` only. `placeOf` skips them. */
export const RESERVED_OBJECTS = 7;
/**
 * The buildings with their place in the city, districts in turn. IDs are new with every seed, so
 * by ID alone the reserved ones could take nearly all of one district.
 */
export const BUILDINGS = `
  SELECT id, city_id, district_id,
    row_number() OVER (PARTITION BY city_id ORDER BY turn, district_id) - 1 AS place
  FROM (SELECT id, city_id, district_id,
          row_number() OVER (PARTITION BY district_id ORDER BY id) AS turn
        FROM geo_object WHERE status = 'ACTIVE' AND type = 'BUILDING') AS in_turn`;
/** An object for one test only: the place in the list is its number. */
export async function objectNo(number: number, cityId = CITY_A) {
  if (number >= RESERVED_OBJECTS) throw new Error('Reserve more objects first');
  const [found] = await query<{ id: string; districtId: string }>(
    stackEnv().GEO_DATABASE_URL,
    `SELECT id, district_id AS "districtId" FROM (${BUILDINGS}) AS building
     WHERE city_id = $1 AND place = $2`,
    [cityId, number],
  );
  if (!found) throw new Error('There are not enough objects');
  return found;
}

export async function categoryIn(visitor: Visitor, cityId = CITY_A, name = 'Road surfacing') {
  const path = `/cities/${cityId}/categories?limit=100`;
  const { items } = await visitor.json<CategoryPage>(visitor.get(path, 200));
  const found = items.find((item) => item.name.en === name);
  if (!found) throw new Error('No such category');
  return found.id;
}

/** Uploaded and completed. Nobody has to wait for its processing before submitting. */
export async function newPhoto(visitor: Visitor): Promise<string> {
  const id = await sentFile(visitor, 'resident');
  await visitor.post(`/media/${id}/complete`, {}, 200);
  return id;
}
export async function photoInCity(visitor: Visitor, cityId: string, bytes: Buffer) {
  const body = { kind: 'PHOTO', size: bytes.length, cityId };
  const ticket = await visitor.json<Parameters<typeof sendForm>[0]>(
    visitor.post('/media/uploads', body, 201),
  );
  await sendForm(ticket, bytes);
  await visitor.post(`/media/${ticket.id}/complete`, {}, 200);
  return ticket.id;
}

export const send = (visitor: Visitor, body: object, key: string = randomUUID()) => {
  remember('idempotency key', key);
  return visitor.call('POST', '/complaints', body, undefined, { 'idempotency-key': key });
};
export interface Wish extends Partial<SubmitComplaint> {
  readonly cityId?: string;
}
/** A complete submission. A new photo is made when none is given. */
export async function contentOf(visitor: Visitor, { cityId, ...wish }: Wish = {}) {
  const body: SubmitComplaint = {
    objectId: wish.objectId ?? (await objectNo(0, cityId)).id,
    categoryId: wish.categoryId ?? (await categoryIn(visitor, cityId)),
    description: wish.description ?? TEXT,
    mediaIds: wish.mediaIds ?? [await newPhoto(visitor)],
  };
  return body;
}
export async function submitted(visitor: Visitor, wish: Wish = {}): Promise<SubmittedComplaint> {
  const response = await send(visitor, await contentOf(visitor, wish));
  if (response.status() !== 201) throw new Error(`Refused: ${await response.text()}`);
  return (await response.json()) as SubmittedComplaint;
}

/** Only for tests of what residents see. Tests of staff actions use `staff-work.ts`. */
export async function asStaff<T>(action: (fixture: ComplaintFixture) => Promise<T>): Promise<T> {
  const pool = new pg.Pool({ connectionString: stackEnv().COMPLAINT_DATABASE_URL, max: 1 });
  const { MEDIA_COMPLAINT_TOKEN: mediaToken } = stackEnv();
  try {
    return await action(new ComplaintFixture({ pool, mediaUrl: url('media'), mediaToken }));
  } finally {
    await pool.end();
  }
}
export async function closeAs(executor: Visitor, id: string): Promise<void> {
  const [staffId, evidence] = await Promise.all([
    accountId(executor, 'staff'),
    processed(executor, 'staff', 'PHOTO'),
  ]);
  await asStaff(async (fixture) => {
    await fixture.take(id, { staffId });
    await fixture.close(id, { staffId, mediaIds: [evidence.id] });
  });
}
export const reject = (id: string) =>
  asStaff((fixture) =>
    fixture.reject(id, { staffId: randomUUID(), reason: 'SPAM', comment: 'Not a problem' }),
  );

/** The broker gives no more at once. */
const MOST_MESSAGES = 1000;
/** Any number that no migration uses. */
const READING_EVENTS = 730_501;
/** While one test reads the queue, its messages are not there for another, so they take turns. */
async function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: stackEnv().COMPLAINT_DATABASE_URL });
  await client.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [READING_EVENTS]);
    return await work();
  } finally {
    // The end of the session gives the turn to the next one.
    await client.end();
  }
}
/** Every event about a complaint so far. They stay in the queue. */
export const complaintEvents = () => inTurn(readEvents);
async function readEvents(): Promise<DomainEvent[]> {
  const answer = await management('POST', `queues/${VHOST}/${COMPLAINT_EVENTS}/get`, {
    ...{ count: MOST_MESSAGES, ackmode: 'ack_requeue_true', encoding: 'auto' },
  });
  const messages = (await answer.json()) as { payload: string }[];
  if (messages.length === MOST_MESSAGES) throw new Error('There may be more messages');
  return messages.map(({ payload }) => JSON.parse(payload) as DomainEvent);
}
export const eventsOf = async (complaintId: string) =>
  (await complaintEvents()).filter(
    ({ data }) => (data as { complaintId?: string }).complaintId === complaintId,
  );

/** What a refused submission leaves as it was. */
export async function stateOf(visitor: Visitor) {
  const id = await accountId(visitor, 'resident');
  return complaintRows(
    `SELECT (SELECT count(*)::int FROM complaint WHERE author_id = $1) AS complaints,
       (SELECT count(*)::int FROM submission WHERE author_id = $1) AS submissions`,
    [id],
  );
}
