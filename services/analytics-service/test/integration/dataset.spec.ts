import { expect, test } from 'vitest';
import { EVENTS } from '../fixtures/reference-dataset.ts';
import { expectDataset, useHarness } from './harness.ts';

const suite = useHarness();

test.each([
  ['in their order', EVENTS],
  ['in the reverse order and then once more', [...EVENTS].reverse().concat(EVENTS)],
])('AC-01 ANL-08 ANL-07: the 88 events %s give the approved facts', async (_name, events) => {
  const { h } = suite;
  await h.declareQueue();
  const program = await h.start();
  await h.publish(events);
  await h.untilProcessed(88);
  await expect.poll(h.waiting, { timeout: 30_000 }).toBe(0);
  // Ends the message in hand, which the broker does not count as waiting.
  await program.end();
  await h.declareQueue();
  expect(await h.waiting()).toBe(0);
  expect(await h.dead()).toBe(0);
  expectDataset(await h.facts());
});
