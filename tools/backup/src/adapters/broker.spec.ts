import * as contracts from '@msrp/contracts/events';
import { expect, test, vi } from 'vitest';
import { readQueues } from './broker.ts';

const asked: string[] = [];
vi.mock('amqplib', () => ({
  connect: () =>
    Promise.resolve({
      on: () => undefined,
      close: () => Promise.resolve(),
      createChannel: () =>
        Promise.resolve({
          on: () => undefined,
          close: () => Promise.resolve(),
          checkQueue: (name: string) => {
            asked.push(name);
            return Promise.resolve({ messageCount: 2, consumerCount: 1 });
          },
        }),
    }),
}));

test('stage2-threshold-email AC-09 NFR-07: a restore looks at every queue of the platform', async () => {
  // From the contracts, so that a new queue cannot be forgotten here.
  const known = Object.entries(contracts)
    .filter(([name]) => name.endsWith('_QUEUE'))
    .map(([, queue]) => queue as contracts.EventQueue);
  expect(known.length).toBeGreaterThanOrEqual(9);
  const names = known.flatMap(({ name, deadLetterName }) => [name, deadLetterName]);
  expect(names).toEqual(
    expect.arrayContaining(['notification.thresholds', 'notification.thresholds.dlq']),
  );
  const found = await readQueues('amqp://broker.test');
  expect([...asked].sort()).toEqual([...names].sort());
  expect(found).toContainEqual({ name: 'notification.thresholds', messages: 2, consumers: 1 });
});
