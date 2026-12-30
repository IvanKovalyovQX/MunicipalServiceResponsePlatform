import { expect, test } from 'vitest';
import { EVENTS } from '../fixtures/reference-dataset.ts';
import { PATIENCE, useHarness } from './harness.ts';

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
