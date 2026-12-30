import { randomUUID } from 'node:crypto';
import { expect, test } from 'vitest';
import type { ComplaintEvent } from '../../src/domain/complaint-facts.ts';
import { complaintId, EVENTS } from '../fixtures/reference-dataset.ts';
import { expectDataset, PATIENCE, useHarness } from './harness.ts';

const suite = useHarness();
const of = (code: string) => EVENTS.filter(({ data }) => data.complaintId === complaintId(code));

test('AC-03 (overlap only) D-08 D-11: what happens during the reading is not lost', async () => {
  const { h } = suite;
  // W is waiting. During the reading it is taken and closed, and N is submitted.
  const [created, taken, closed] = of('C01') as [ComplaintEvent, ComplaintEvent, ComplaintEvent];
  const submitted = of('C02')[0] as ComplaintEvent;
  const live = [taken, closed, submitted];
  h.history.events = EVENTS.filter(
    ({ data }) => ![created, submitted].some((it) => it.data.complaintId === data.complaintId),
  ).concat(created);
  h.history.pageSize = 20;
  const second = h.history.holdPage(2);
  await h.start();
  await second.arrived;
  // No queue existed before the start, so these are lost if the reading began before the binding.
  await h.publish(live);
  await h.untilProcessed(3);
  expect((await h.state()).completed_at).toBeNull();
  second.release();
  await h.untilComplete();

  const { complaints, closings } = await h.facts();
  expect(complaints).toHaveLength(27);
  const find = (code: string) => complaints.find((it) => it.complaint_id === complaintId(code));
  expect(find('C01')).toMatchObject({ state: 'CLOSED', state_version: 3 });
  expect(closings.filter((it) => it.complaint_id === complaintId('C01'))).toHaveLength(1);
  expect(find('C02')).toMatchObject({ submitted_at: submitted.occurredAt, state: 'OPEN' });
  expect(h.history.mostAtOnce).toBe(1);
});

test('AC-04 (a shorter outage) D-08: the history is read when complaint-service is back', async () => {
  const { h } = suite;
  h.history.events = EVENTS;
  await h.history.down();
  try {
    const program = await h.start();
    await expect
      .poll(() => program.errors().map(({ message }) => message), PATIENCE)
      .toContain('the history of complaints could not be read, will retry');
    expect(await h.health('live')).toBe(200);
    expect(await h.state()).toEqual({ completed_at: null, last_read_at: null });
    expect(await h.count('complaint_fact')).toBe(0);
  } finally {
    await h.history.up();
  }
  await h.untilComplete();
  expectDataset(await h.facts());
});

test('AC-04 (killed) D-08: a reading that was cut off is finished after the next start', async () => {
  const { h } = suite;
  h.history.events = EVENTS;
  h.history.pageSize = 30;
  const last = h.history.holdPage(3);
  const first = await h.start();
  await last.arrived;
  await first.end('SIGKILL');
  last.release();
  expect(await h.count('complaint_fact')).toBeGreaterThan(0);
  expect((await h.state()).completed_at).toBeNull();
  await h.start();
  await h.untilComplete();
  expectDataset(await h.facts());
});

test('spec 4.3: a wrong event of the history is named, the rest is applied', async () => {
  const { h } = suite;
  const wrong = { ...of('C01')[0], eventId: randomUUID(), data: { comment: 'MARKER-4471' } };
  h.history.events = [...EVENTS, wrong];
  const program = await h.start();
  await expect.poll(async () => (await h.state()).last_read_at, PATIENCE).not.toBeNull();
  expect((await h.state()).completed_at).toBeNull();
  expectDataset(await h.facts());
  expect(program.errors()).toMatchObject([{ eventId: wrong.eventId }]);
  expect(program.output).not.toContain('MARKER-4471');
});

test('AC-10 (b) D-11: an impossible time in the history is named, the rest is applied', async () => {
  const { h } = suite;
  const closed = EVENTS.find(({ type }) => type === 'complaint.closed.v1') as ComplaintEvent;
  const wrong = [
    ['slaStartedAt', '2026-13-01T00:00:00Z'],
    ['dueAt', '2026-02-30T00:00:00Z'],
    ['closedAt', '2026-01-01T24:00:00Z'],
    ['closedAt', '0000-01-01T00:00:00Z'],
  ].map(([field = '', time]) => ({
    ...{ ...closed, eventId: randomUUID() },
    data: { ...closed.data, [field]: time },
  }));
  h.history.events = [...EVENTS, ...wrong];
  const program = await h.start();
  await expect.poll(async () => (await h.state()).last_read_at, PATIENCE).not.toBeNull();
  expect((await h.state()).completed_at).toBeNull();
  expectDataset(await h.facts());
  expect(
    program
      .errors()
      .map(({ eventId }) => eventId)
      .sort(),
  ).toEqual(wrong.map(({ eventId }) => eventId).sort());
  for (const { data } of wrong) {
    expect(program.output).not.toContain(data.complaintId);
    for (const time of ['2026-13-01', '2026-02-30', 'T24:00', '0000-01-01']) {
      expect(program.output).not.toContain(time);
    }
  }
});
