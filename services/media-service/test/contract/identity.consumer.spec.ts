import { fileURLToPath } from 'node:url';
import { parseEvent } from '@msrp/contracts/events';
import { MatchersV3, MessageConsumerPact } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { receiveEvent } from '../../src/application/receive-event.ts';

const { regex, uuid } = MatchersV3;
const ID = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
// The provider name of the messages of identity-service, as in the pact of notification-service.
const pact = new MessageConsumerPact({
  consumer: 'media-service',
  provider: 'identity-service-events',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});

test('PRV-07 D-05: citizen.deleted.v1 removes the files of that account', async () => {
  await pact
    .given('a resident has deleted the account')
    .expectsToReceive('a deleted account')
    .withContent({
      eventId: uuid(ID),
      type: 'citizen.deleted.v1',
      occurredAt: regex('\\d{4}-\\d{2}-\\d{2}T[\\d:.]+Z', '2026-12-25T11:00:00.000Z'),
      correlationId: uuid(ID),
      data: { citizenId: uuid(ID) },
    })
    .verify(async ({ contents }) => {
      const calls: unknown[] = [];
      const now = new Date();
      await receiveEvent(parseEvent(contents), {
        store: {
          deleteOwner: (...args) => {
            calls.push(args);
            return Promise.resolve(['one file']);
          },
        },
        discard: { files: (ids) => Promise.resolve(void calls.push(ids)) },
        clock: { now: () => now },
      });
      expect(calls).toEqual([[ID, ID, now], ['one file']]);
    });
});
