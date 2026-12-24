import { afterEach, expect, test } from 'vitest';
import type { PoolClient } from 'pg';
import {
  createPool,
  PostgresDeliveryStore,
} from '../../src/infrastructure/postgres-delivery-store.ts';
import { databaseUrl, emailsTo, startDatabase, stopDatabase } from './environment.ts';
import { START, useNotificationSuite } from './harness.ts';

const suite = useNotificationSuite();
afterEach(startDatabase);

test('AC-87 NOT-07: a database outage loses, repeats and dead-letters nothing', async () => {
  const app = await suite.start();
  const before = suite.confirmation('before');
  await suite.publish(before.event);
  await suite.waitFor(before.event, { status: 'SENT' });

  const { event, recipient, link } = suite.confirmation('outage');
  try {
    await stopDatabase();
    await suite.publish(event);
    // Waits of 1 s and 2 s pass between these three attempts to save the event.
    const failures = () =>
      suite.output.filter((line) => line.includes('not saved') && line.includes(event.eventId));
    await expect.poll(failures, { timeout: 15_000 }).toHaveLength(3);
    expect(await emailsTo(recipient)).toEqual([]);
  } finally {
    await startDatabase();
  }

  await suite.waitFor(event, { status: 'SENT', attempts: 1 }, 20_000);
  const emails = await emailsTo(recipient);
  expect(emails).toHaveLength(1);
  expect(emails[0]!.Text).toContain(link);
  expect(await suite.deadLetters()).toBe(0);
  await suite.stop(app);
});

test('AC-87 DF-26: losing the database while an email is being sent gives one email', async () => {
  const app = await suite.start();
  const { event, emailRequestId, recipient, notice } = suite.confirmation('in-flight');
  const asked = Promise.withResolvers<void>();
  const answer = Promise.withResolvers<void>();
  suite.identity.emailRequest(emailRequestId, async () => {
    asked.resolve();
    await answer.promise;
    return { status: 200, body: notice };
  });
  await suite.publish(event);
  await asked.promise;
  // The row is locked and no query runs: the connection is lost at its most fragile moment.
  try {
    await stopDatabase();
    answer.resolve();
    await expect.poll(() => emailsTo(recipient)).toHaveLength(1);
  } finally {
    await startDatabase();
  }
  await suite.waitFor(event, { status: 'SENT' }, 20_000);
  expect(await emailsTo(recipient)).toHaveLength(1);
  await suite.stop(app);
});

test('AC-87 NOT-07: connections lost before a transaction begins do not use up the pool', async () => {
  const pool = createPool(databaseUrl, () => undefined);
  const store = new PostgresDeliveryStore(pool);
  const handleNext = () =>
    store.handleNextDue(START, [], () => Promise.reject(new Error('unused')));
  const loseConnection = (client: PoolClient) =>
    void client.query('SELECT pg_terminate_backend(pg_backend_pid())').catch(() => undefined);
  await suite.db.query('TRUNCATE delivery');

  pool.on('acquire', loseConnection);
  // More than the pool holds.
  for (let count = 0; count < pool.options.max + 2; count++) {
    await expect(handleNext()).rejects.toThrow();
  }
  pool.off('acquire', loseConnection);

  expect(await handleNext()).toBe(false);
  expect(pool.totalCount).toBe(pool.idleCount);
  await pool.end();
});
