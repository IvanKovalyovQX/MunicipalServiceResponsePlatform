import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import type { Database } from '../src/domain/databases.ts';
import { checkedSet } from './support/restored.ts';
import type { Result } from './support/run.ts';
import { World, type Case, type Target } from './support/world.ts';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** The restore happens later than the backup, so the two windows differ. */
const NOW = new Date(Date.now() + 2 * HOUR);
const before = (time: Date | number, ms: number) => new Date(Number(time) - ms);

let world: World;
let source: Case;
let target: Target;
let result: Result;
let [set, newer] = ['', ''];
const ids: Record<string, string> = {};

interface Event {
  readonly database: Database;
  readonly type: string;
  readonly at: Date;
  /** Null for an event that was not sent before the backup. */
  readonly sentAt?: Date | null;
}
const SENT = new Date('2026-01-01T00:00:00.000Z');
async function addEvent(
  { data }: Case,
  label: string,
  { database, type, at, sentAt = SENT }: Event,
) {
  ids[label] = randomUUID();
  await data.sql(
    database,
    `INSERT INTO outbox (id, type, payload, correlation_id, occurred_at, published_at)
     VALUES ($1, $2, '{}', $1, $3, $4)`,
    [ids[label], type, at, sentAt],
  );
}
const publishedAt = async (database: Database, label: string) =>
  (
    (await target.data.sql(database, 'SELECT published_at FROM outbox WHERE id = $1', [
      ids[label],
    ])) as { published_at: Date | null }[]
  )[0]?.published_at;

/** Waiting emails of the three kinds with one age. */
async function addEmails({ data }: Case, label: string, createdAt: Date) {
  for (const kind of ['account', 'notice', 'expanded', 'waiting', 'sent']) {
    ids[`${label} ${kind}`] = randomUUID();
  }
  const id = (kind: string) => ids[`${label} ${kind}`];
  await data.sql(
    'notification',
    `INSERT INTO delivery (event_id, correlation_id, kind, reference_id, status, next_attempt_at, created_at)
     VALUES ($1, $1, 'EMAIL', $1, 'PENDING', now(), $2)`,
    [id('account'), createdAt],
  );
  for (const [kind, status] of [
    ['notice', 'PENDING'],
    ['expanded', 'EXPANDED'],
  ] as const) {
    await data.sql(
      'notification',
      `INSERT INTO complaint_notice (event_id, correlation_id, kind, complaint_id, status, next_attempt_at, created_at)
       VALUES ($1, $1, 'received', $1, $2, now(), $3)`,
      [id(kind), status, createdAt],
    );
  }
  await data.sql(
    'notification',
    `INSERT INTO complaint_delivery (id, event_id, resident_id, status, next_attempt_at, sent_at)
     VALUES ($1, $3, $1, 'PENDING', now(), NULL), ($2, $3, NULL, 'SENT', now(), now())`,
    [id('waiting'), id('sent'), id('expanded')],
  );
}

beforeAll(async () => {
  world = await World.create({ hasBroker: true });
  source = await world.case();
  await source.data.sql('notification', 'DELETE FROM delivery');
  const made = Date.now();
  // The first snapshot is taken within the next minute.
  const [inside, outside] = [before(made, DAY - 60_000), before(made, DAY)];
  for (const [database, type] of [
    ['media', 'media.ready.v1'],
    ['media', 'media.failed.v1'],
    ['identity', 'staff.access-changed.v1'],
  ] as const) {
    await addEvent(source, `${type} inside`, { database, type, at: inside });
    await addEvent(source, `${type} outside`, { database, type, at: outside });
  }
  for (const [database, type] of [
    ['complaint', 'complaint.created.v1'],
    ['complaint', 'complaint.closed.v1'],
    ['complaint', 'complaint.rejected.v1'],
    ['identity', 'identity.email-requested.v1'],
    ['identity', 'staff.access-decided.v1'],
  ] as const) {
    const at = before(NOW, DAY);
    await addEvent(source, `${type} kept`, { database, type, at });
    await addEvent(source, `${type} old`, { database, type, at: before(at, 1) });
    const waiting = { database, type, sentAt: null };
    await addEvent(source, `${type} waiting`, { ...waiting, at });
    await addEvent(source, `${type} dropped`, { ...waiting, at: before(at, 1) });
  }
  const longAgo = before(made, 90 * DAY);
  await addEvent(source, 'deletion', {
    database: 'identity',
    type: 'citizen.deleted.v1',
    at: longAgo,
  });
  await addEvent(source, 'unused', {
    database: 'complaint',
    type: 'complaint.taken.v1',
    at: inside,
  });

  await addEmails(source, '23 h', before(NOW, 23 * HOUR));
  await addEmails(source, '24 h', before(NOW, DAY));
  await addEmails(source, 'older', before(NOW, DAY + 1));
  await source.data.sql('complaint', `SELECT setval('complaint_number', 100007)`);
  set = await checkedSet(source);
  await source.data.sql('complaint', `SELECT setval('complaint_number', 100500)`);
  expect((await source.run('create')).code).toBe(0);
  newer = (await source.sets()).at(-1) ?? '';
  target = await world.target(source);
  result = await target.restore(set, { now: NOW });
});
afterAll(() => world?.close());

test('AC-06 P-3: changes of files and access are sent again from 24 hours before the first snapshot', async () => {
  expect(result.code, result.output).toBe(0);
  for (const [database, type] of [
    ['media', 'media.ready.v1'],
    ['media', 'media.failed.v1'],
    ['identity', 'staff.access-changed.v1'],
  ] as const) {
    expect(await publishedAt(database, `${type} inside`), type).toBeNull();
    expect(await publishedAt(database, `${type} outside`), type).toEqual(SENT);
  }
  expect(await publishedAt('identity', 'deletion')).toBeNull();
  expect(await publishedAt('complaint', 'unused')).toEqual(SENT);
});

test.each([
  ['complaint', 'complaint.created.v1'],
  ['complaint', 'complaint.closed.v1'],
  ['complaint', 'complaint.rejected.v1'],
  ['identity', 'identity.email-requested.v1'],
  ['identity', 'staff.access-decided.v1'],
] as const)(
  'AC-07 NOT-07: in %s, %s is sent when it is exactly 24 hours old, and never when it is older',
  async (database, type) => {
    expect(await publishedAt(database, `${type} kept`)).toBeNull();
    expect(await publishedAt(database, `${type} waiting`)).toBeNull();
    expect(await publishedAt(database, `${type} old`)).toEqual(SENT);
    expect(await publishedAt(database, `${type} dropped`)).toEqual(NOW);
  },
);

test('AC-07 NOT-07: waiting emails older than 24 hours are cancelled, and the output counts them', async () => {
  const { sql } = target.data;
  const statusOf = async (label: string) => {
    const [row] = (await sql(
      'notification',
      `SELECT (SELECT status FROM delivery WHERE event_id = $1) AS account,
         (SELECT status FROM complaint_notice WHERE event_id = $2) AS notice,
         (SELECT status FROM complaint_notice WHERE event_id = $3) AS expanded,
         (SELECT status || ' ' || (resident_id IS NOT NULL) FROM complaint_delivery WHERE id = $4) AS waiting,
         (SELECT status FROM complaint_delivery WHERE id = $5) AS sent`,
      ['account', 'notice', 'expanded', 'waiting', 'sent'].map((kind) => ids[`${label} ${kind}`]),
    )) as object[];
    return row;
  };
  const same = { expanded: 'EXPANDED', sent: 'SENT' };
  const kept = { ...same, account: 'PENDING', notice: 'PENDING', waiting: 'PENDING true' };
  expect(await statusOf('23 h')).toEqual(kept);
  expect(await statusOf('24 h')).toEqual(kept);
  expect(await statusOf('older')).toEqual({
    ...{ ...same, account: 'CANCELLED', notice: 'CANCELLED', waiting: 'CANCELLED false' },
  });
  expect(result.output).toContain(
    'Emails older than 24 hours: 3 waiting ones cancelled, 5 events will not be sent',
  );
});

test('AC-08 DF-07 P-4: the numbers go on after those of a newer backup', async () => {
  expect(newer > set).toBe(true);
  expect(result.output).toContain('The next complaint gets the number 110501');
  const [row] = await target.data.sql(
    'complaint',
    `SELECT nextval('complaint_number')::int AS next`,
  );
  expect(row).toEqual({ next: 110_501 });
});

test('AC-08 DF-07 P-4: a newest backup with a lower number does not make numbers repeat', async () => {
  // A backup of a system whose numbers had started again.
  await source.data.sql('complaint', `SELECT setval('complaint_number', 100001)`);
  const { code: made, output: making } = await source.run('create');
  expect(made, making).toBe(0);
  const newest = (await source.sets()).at(-1) ?? '';
  expect(newest > newer).toBe(true);
  const { sequences } = (await source.manifest(newest)).databases.complaint;
  expect(sequences['public.complaint_number']).toBe(100_001);

  const other = await world.target(source);
  const { code, output } = await other.restore(set, { now: NOW });
  expect(code, output).toBe(0);
  expect(output).toContain('The next complaint gets the number 110501');
  const [row] = await other.data.sql(
    'complaint',
    `SELECT nextval('complaint_number')::int AS next`,
  );
  expect(row).toEqual({ next: 110_501 });
}, 120_000);

test('AC-06 invariants 2 and 7: no status and no log entry of a complaint is changed', async () => {
  for (const table of ['complaint', 'complaint_log', 'complaint_media']) {
    const select = `SELECT to_jsonb(t) AS row FROM ${table} t ORDER BY to_jsonb(t)::text`;
    const saved = await source.data.sql('complaint', select);
    expect(saved.length).toBeGreaterThan(0);
    expect(await target.data.sql('complaint', select)).toEqual(saved);
  }
});

test.each(['complaint', 'identity'] as const)(
  'AC-06 P-3: an event in %s that this code does not know ends the restore with 1',
  async (database) => {
    const it = await world.case();
    await addEvent(it, 'unknown', { database, type: 'something.new.v1', at: new Date() });
    const name = await checkedSet(it);
    const { code, output } = await (await world.target(it)).restore(name);
    expect(output).toContain('Failed: the backup holds events of a type that is not known');
    expect(output).toContain('The restore is not finished');
    expect(code).toBe(1);
    // The next one starts on a clean server.
    await clean(it, name);
  },
);
/** Ends what is left on the server: only this file has made it. */
async function clean(it: Case, name: string): Promise<void> {
  expect(await it.sets()).toContain(name);
  for (const database of ['complaint', 'identity', 'catalog', 'geo', 'media', 'notification']) {
    await world.administer(`DROP DATABASE IF EXISTS msrp_restore_${database} WITH (FORCE)`);
  }
  await world.administer('DROP DATABASE msrp_restore');
}
