import { randomUUID } from 'node:crypto';
import { expect, test } from 'vitest';
import { EVENTS } from '../fixtures/reference-dataset.ts';
import { PATIENCE, useHarness } from './harness.ts';
import type { ComplaintEvent } from '../../src/domain/complaint-facts.ts';

const suite = useHarness();

test('AC-06 D-09 invariant 8: a wrong message is put aside and its content is not logged', async () => {
  const { h } = suite;
  const program = await h.start();
  await h.untilComplete();
  const closed = EVENTS.find(({ type }) => type === 'complaint.closed.v1');
  const [created] = EVENTS;
  if (!closed || !created) throw new Error('Not in the dataset');
  const data: Record<string, unknown> = { ...closed.data, comment: 'MARKER-4471' };
  delete data.resolutionNo;
  await h.send(JSON.stringify({ ...closed, data }));
  await h.publish([created]);
  await h.untilProcessed(1);

  await expect.poll(h.dead, PATIENCE).toBe(1);
  const dead = await h.takeDead();
  expect(dead && dead.content.toString()).toContain('MARKER-4471');
  await expect.poll(() => program.errors().length, PATIENCE).toBe(1);
  const [line] = program.errors();
  expect(line).toMatchObject({ service: 'analytics-service', task: 'analytics.complaints' });
  expect(line?.message).toBe('event rejected: /data required');
  expect(program.output).not.toContain('MARKER-4471');
  const [fact] = await h.rows('SELECT complaint_id FROM complaint_fact');
  expect(fact?.complaint_id).toBe(created.data.complaintId);
  expect(await h.count('complaint_closing')).toBe(0);
});

const BAD_TIMES = [
  '2026-13-01T00:00:00Z',
  '2026-02-30T00:00:00Z',
  '2026-01-01T24:00:00Z',
  '0000-01-01T00:00:00Z',
];
const FIELDS = ['occurredAt', 'slaStartedAt', 'dueAt', 'closedAt'];

test('AC-10 (a) D-11: an impossible time is put aside at once, and the events after it are applied', async () => {
  const { h } = suite;
  const program = await h.start();
  await h.untilComplete();
  const closed = EVENTS.find(({ type }) => type === 'complaint.closed.v1') as ComplaintEvent;
  const right = EVENTS.filter(
    ({ type, data }) =>
      type === 'complaint.created.v1' && data.complaintId !== closed.data.complaintId,
  );
  const cases = BAD_TIMES.flatMap((time) => FIELDS.map((field) => ({ time, field })));
  expect(right.length).toBeGreaterThanOrEqual(cases.length);
  for (const [index, { time, field }] of cases.entries()) {
    const data = field === 'occurredAt' ? closed.data : { ...closed.data, [field]: time };
    const occurredAt = field === 'occurredAt' ? time : closed.occurredAt;
    await h.send(JSON.stringify({ ...closed, eventId: randomUUID(), occurredAt, data }));
    await h.publish([right[index] as ComplaintEvent]);
    await h.untilProcessed(index + 1);
  }
  await expect.poll(h.dead, PATIENCE).toBe(cases.length);
  expect(await h.waiting()).toBe(0);
  // One line for each: after a second attempt there would be more.
  expect(program.errors().map(({ message }) => message)).toEqual(
    cases.map(({ field }) => `event rejected: ${field} is no real time`),
  );
  const applied = right.slice(0, cases.length).map(({ data }) => data.complaintId);
  const { complaints, closings } = await h.facts();
  expect(complaints.map((it) => it.complaint_id)).toEqual(applied.toSorted());
  expect(closings).toEqual([]);
});
