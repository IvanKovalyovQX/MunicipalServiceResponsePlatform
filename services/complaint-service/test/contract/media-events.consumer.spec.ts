import { fileURLToPath } from 'node:url';
import { parseEvent } from '@msrp/contracts/events';
import { MatchersV3, MessageConsumerPact } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { receiveFileEvent } from '../../src/application/receive-event.ts';

const { regex, uuid } = MatchersV3;
const ID = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
const pact = new MessageConsumerPact({
  consumer: 'complaint-service',
  provider: 'media-service-events',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
const envelope = {
  eventId: uuid(ID),
  occurredAt: regex('\\d{4}-\\d{2}-\\d{2}T[\\d:.]+Z', '2026-12-25T11:00:00.000Z'),
  correlationId: uuid(ID),
};

test.each([
  ['a ready file', 'media.ready.v1', {}, null],
  ['a failed file', 'media.failed.v1', { reason: regex('[A-Z_]+', 'DAMAGED') }, 'DAMAGED'],
])('CMP-02 D-02: %s changes the file of a complaint', async (name, type, more, failure) => {
  await pact
    .given('files have been processed')
    .expectsToReceive(name)
    .withContent({ ...envelope, type, data: { mediaId: uuid(ID), ...more } })
    .verify(async ({ contents }) => {
      const calls: unknown[] = [];
      await receiveFileEvent(parseEvent(contents), {
        applyFile: (...args) => Promise.resolve(void calls.push(args)),
      });
      expect(calls).toEqual([[ID, { id: ID, failure }]]);
    });
});
