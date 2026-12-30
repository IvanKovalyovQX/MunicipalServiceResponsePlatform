import { expect, test } from 'vitest';
import type { ComplaintEvent } from '../../src/domain/complaint-facts.ts';
import { openPool } from '../../src/infrastructure/database.ts';
import { PostgresFactStore } from '../../src/infrastructure/postgres-fact-store.ts';
import { EVENTS } from '../fixtures/reference-dataset.ts';
import { expectDataset, PATIENCE, useHarness } from './harness.ts';

const suite = useHarness();

/** The same each time, so that a failure can be repeated. */
function randomFrom(seed: number) {
  let state = seed;
  return () => (state = (state * 48_271) % 2_147_483_647) / 2_147_483_647;
}
function shuffled(random: () => number): ComplaintEvent[] {
  return EVENTS.map((event) => ({ event, place: random() }))
    .sort((one, other) => one.place - other.place)
    .map(({ event }) => event);
}

test('spec 4.5: the database accepts every part of the events in every order', async () => {
  const { h } = suite;
  const random = randomFrom(4_471);
  const pool = openPool((h.pool.options as { connectionString: string }).connectionString);
  try {
    const store = new PostgresFactStore(pool);
    for (let round = 0; round < 25; round++) {
      await store.clear();
      const events = shuffled(random);
      const middle = Math.floor(random() * events.length);
      // One at a time, as from the queue, and then a page.
      for (const event of events.slice(0, middle)) await store.apply([event]);
      await store.apply(events.slice(middle));
      expectDataset(await h.facts());
      const before = await h.everything();
      await store.apply(events.slice(0, 40));
      expect(await h.everything()).toEqual(before);
    }
  } finally {
    await pool.end();
  }
});

test('spec 4.3 NFR-06: an outage of the database delays events and loses none', async () => {
  const { h } = suite;
  const program = await h.start();
  await h.untilComplete();
  await h.database.down();
  try {
    expect(await h.health('ready')).toBe(503);
    expect(await h.health('live')).toBe(200);
    await h.publish(EVENTS);
    await expect
      .poll(() => program.errors().map(({ message }) => message), PATIENCE)
      .toContain('event not applied, will retry');
  } finally {
    await h.database.up();
  }
  await h.untilProcessed(88);
  expect(await h.dead()).toBe(0);
  expectDataset(await h.facts());
});

test('D-08: without a broker the history waits for the queue', async () => {
  const { h } = suite;
  h.history.events = EVENTS;
  // Nothing listens on this port.
  const program = await h.start({ RABBITMQ_URL: 'amqp://127.0.0.1:1' });
  await expect
    .poll(() => program.errors().map(({ message }) => message), PATIENCE)
    .toContain('broker unavailable');
  expect(h.history.requests).toBe(0);
  await program.end();
  await h.start();
  await h.untilComplete();
  expectDataset(await h.facts());
});

test('AC-NFR-03 (its own part) D-19: the service holds at most five connections', async () => {
  const { h } = suite;
  h.history.events = EVENTS;
  await h.declareQueue();
  await h.publish(EVENTS);
  await h.start();
  let most = 0;
  await expect
    .poll(async () => {
      await Promise.all(Array.from({ length: 10 }, () => h.health('ready')));
      const [row] = await h.rows<{ n: number }>(
        `SELECT count(*)::int AS n FROM pg_stat_activity
         WHERE datname = current_database() AND pid <> pg_backend_pid()`,
      );
      most = Math.max(most, row?.n ?? 0);
      return h.count('processed_event');
    }, PATIENCE)
    .toBe(88);
  // The pool of the test holds up to two itself.
  expect(most).toBeGreaterThan(0);
  expect(most).toBeLessThanOrEqual(5 + 1);
});
