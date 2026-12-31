import type pg from 'pg';
import { Failure } from '../domain/failure.ts';
import { KNOWN_EVENTS, typesOf } from '../domain/event-window.ts';
import { lastNumber } from '../domain/number-jump.ts';

export interface EventTimes {
  readonly dataFrom: Date;
  readonly emailsFrom: Date;
  readonly now: Date;
}

async function inTransaction<T>(client: pg.Client, work: () => Promise<T>): Promise<T> {
  await client.query('BEGIN');
  const result = await work();
  await client.query('COMMIT');
  return result;
}
const change = async (client: pg.Client, text: string, values: unknown[]) =>
  (await client.query(text, values)).rowCount ?? 0;

/** A new type of event has to be thought about before a restore can treat it. */
export async function requireKnownEvents(client: pg.Client): Promise<void> {
  const { rowCount } = await client.query('SELECT 1 FROM outbox WHERE type <> ALL($1) LIMIT 1', [
    KNOWN_EVENTS,
  ]);
  if (rowCount) throw new Failure('Failed: the backup holds events of a type that is not known');
}

/** Which saved events of `complaint`, `media` and `analytics` are sent again, and which never. */
export const markEvents = (client: pg.Client, { dataFrom, emailsFrom, now }: EventTimes) =>
  inTransaction(client, async () => {
    await requireKnownEvents(client);
    const again = 'UPDATE outbox SET published_at = NULL WHERE type = ANY($1)';
    const data = await change(client, `${again} AND occurred_at >= $2`, [
      typesOf('DATA'),
      dataFrom,
    ]);
    const emails = await change(client, `${again} AND occurred_at >= $2`, [
      typesOf('EMAIL'),
      emailsFrom,
    ]);
    const dropped = await change(
      client,
      `UPDATE outbox SET published_at = $3
       WHERE type = ANY($1) AND occurred_at < $2 AND published_at IS NULL`,
      [typesOf('EMAIL'), emailsFrom, now],
    );
    return { events: data + emails, droppedEmailEvents: dropped };
  });

/** Emails that have waited for too long (NOT-07). Returns how many. */
export const cancelOldEmails = (client: pg.Client, emailsFrom: Date) =>
  inTransaction(client, async () => {
    const values = [emailsFrom];
    // First: an email to one person has the age of its notice.
    const toResidents = await change(
      client,
      `UPDATE complaint_delivery d SET status = 'CANCELLED', resident_id = NULL
       FROM complaint_notice n
       WHERE n.event_id = d.event_id AND d.status = 'PENDING' AND n.created_at < $1`,
      values,
    );
    const toControllers = await change(
      client,
      `UPDATE threshold_delivery d SET status = 'CANCELLED', staff_id = NULL
       FROM threshold_notice n
       WHERE n.event_id = d.event_id AND d.status = 'PENDING' AND n.created_at < $1`,
      values,
    );
    const old = `SET status = 'CANCELLED' WHERE status = 'PENDING' AND created_at < $1`;
    return (
      toResidents +
      toControllers +
      (await change(client, `UPDATE complaint_notice ${old}`, values)) +
      (await change(client, `UPDATE threshold_notice ${old}`, values)) +
      (await change(client, `UPDATE delivery ${old}`, values))
    );
  });

export const COMPLAINT_NUMBER = 'complaint_number';

/** Returns the number that the next complaint gets. */
export async function skipNumbers(client: pg.Client, saved: readonly number[]): Promise<number> {
  const { rows } = await client.query<{ value: number }>(
    `SELECT coalesce(last_value, start_value - 1)::int AS value FROM pg_sequences
     WHERE schemaname = 'public' AND sequencename = $1`,
    [COMPLAINT_NUMBER],
  );
  if (!rows[0]) throw new Failure('Failed: the backup has no numbers of complaints');
  const last = lastNumber(rows[0].value, saved);
  await client.query('SELECT setval($1::regclass, $2)', [`public.${COMPLAINT_NUMBER}`, last]);
  return last + 1;
}
