import { expect, test } from 'vitest';
import { emptyRestoredFacts } from '../../src/application/restore.ts';
import { complaintId, EVENTS } from '../fixtures/reference-dataset.ts';
import { expectDataset, PATIENCE, useHarness } from './harness.ts';

const suite = useHarness();
const P = complaintId('C04');
const Q = '99999999-0000-4000-8000-000000000001';

test('AC-05 D-08 D-09: a restart repairs the facts, a rebuild makes them new', async () => {
  const { h } = suite;
  h.history.events = EVENTS;
  await h.declareQueue();
  const first = await h.start();
  await h.untilComplete();
  // Every event is also known from the queue: a reading must not skip those.
  await h.publish(EVENTS);
  await h.untilProcessed(88);
  expectDataset(await h.facts());

  const spoil = async () => {
    await h.rows('DELETE FROM complaint_closing WHERE complaint_id = $1', [P]);
    await h.rows('DELETE FROM complaint_fact WHERE complaint_id = $1', [P]);
  };
  await spoil();
  await h.rows(
    `INSERT INTO complaint_fact (complaint_id, city_id, district_id, state_version, place_version,
       reopened_version, is_overdue) VALUES ($1, $1, $1, 1, 1, 1, false)`,
    [Q],
  );
  const before = (await h.state()).last_read_at;
  await first.end();
  await h.start();
  await expect.poll(async () => (await h.state()).last_read_at, PATIENCE).not.toEqual(before);
  const { complaints, closings } = await h.facts();
  expect(complaints.map((it) => it.complaint_id)).toContain(Q);
  expectDataset({ complaints: complaints.filter((it) => it.complaint_id !== Q), closings });

  await spoil();
  const rebuild = h.rebuild();
  expect(await rebuild.exited, rebuild.output).toBe(0);
  expect(rebuild.output).toContain('27 complaints, 16 closings');
  expectDataset(await h.facts());
  expect((await h.state()).completed_at).not.toBeNull();

  const kept = [await h.everything(), await h.state(), await h.count('complaint_fact')];
  await h.history.down();
  try {
    const refused = h.rebuild();
    expect(await refused.exited).not.toBe(0);
    expect(refused.output).toContain('complaint-service gave no history (HISTORY_UNAVAILABLE)');
  } finally {
    await h.history.up();
  }
  expect([await h.everything(), await h.state(), await h.count('complaint_fact')]).toEqual(kept);
});

test('spec 4.4: an event that arrives during a rebuild is kept', async () => {
  const { h } = suite;
  const late = EVENTS.filter(({ data }) => data.complaintId === P);
  h.history.events = EVENTS.filter((event) => !late.includes(event));
  h.history.pageSize = 30;
  await h.start();
  await h.untilComplete();
  // The first request only asks whether there is an answer.
  const page = h.history.holdPage(3);
  const rebuild = h.rebuild();
  await page.arrived;
  expect((await h.state()).completed_at).toBeNull();
  await h.publish(late);
  await h.untilProcessed(late.length);
  page.release();
  expect(await rebuild.exited, rebuild.output).toBe(0);
  expectDataset(await h.facts());
});

test('spec 4.4: a rebuild that fails half way says so, and the next start finishes it', async () => {
  const { h } = suite;
  h.history.events = EVENTS;
  h.history.pageSize = 30;
  const first = await h.start();
  await h.untilComplete();
  await first.end();
  const page = h.history.holdPage(3);
  const rebuild = h.rebuild();
  await page.arrived;
  await h.history.down();
  expect(await rebuild.exited).not.toBe(0);
  expect((await h.state()).completed_at).toBeNull();
  expect(await h.count('complaint_fact')).toBeLessThan(27);
  await h.history.up();
  await h.start();
  await h.untilComplete();
  expectDataset(await h.facts());
});

test('spec 4.4: a rebuild waits until the reading of the service has ended', async () => {
  const { h } = suite;
  h.history.events = EVENTS;
  h.history.pageSize = 30;
  const page = h.history.holdPage(2);
  await h.start();
  await page.arrived;
  const rebuild = h.rebuild();
  // Its question for the first page has been answered, so it waits for the lock now.
  await expect.poll(() => h.history.requests, PATIENCE).toBe(3);
  await expect
    .poll(async () => {
      const [row] = await h.rows<{ n: number }>(
        `SELECT count(*)::int AS n FROM pg_stat_activity
         WHERE datname = current_database() AND query LIKE '%pg_try_advisory_lock%'
           AND pid <> pg_backend_pid()`,
      );
      return row?.n;
    }, PATIENCE)
    .toBe(2);
  expect(await h.count('complaint_fact')).toBeGreaterThan(0);
  page.release();
  expect(await rebuild.exited, rebuild.output).toBe(0);
  expect(h.history.mostAtOnce).toBe(2);
  expectDataset(await h.facts());
});

test('spec 4.2 D-06: the restore empties the facts and the history fields, all or nothing', async () => {
  const { h } = suite;
  h.history.events = EVENTS;
  const program = await h.start();
  await h.untilComplete();
  await h.publish(EVENTS.slice(0, 3));
  await h.untilProcessed(3);
  await program.end();
  await h.rows('CREATE TABLE by_hand AS SELECT 1 AS id');
  try {
    // The last statement fails, after the facts were removed.
    await h.rows('ALTER TABLE history_state ADD CONSTRAINT stay CHECK (last_read_at IS NOT NULL)');
    await expect(emptyRestoredFacts(h.databaseUrl)).rejects.toThrow('stay');
    expectDataset(await h.facts());
    expect(await h.count('processed_event')).toBe(3);
    expect((await h.state()).completed_at).not.toBeNull();

    await h.rows('ALTER TABLE history_state DROP CONSTRAINT stay');
    await emptyRestoredFacts(h.databaseUrl);
    expect(await h.facts()).toEqual({ complaints: [], closings: [] });
    expect(await h.count('processed_event')).toBe(0);
    expect(await h.state()).toEqual({ completed_at: null, last_read_at: null });
    expect(await h.count('by_hand')).toBe(1);
  } finally {
    await h.rows('ALTER TABLE history_state DROP CONSTRAINT IF EXISTS stay');
    await h.rows('DROP TABLE by_hand');
  }
});
