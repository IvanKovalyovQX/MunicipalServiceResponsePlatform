import { fileURLToPath } from 'node:url';
import { parseEvent } from '@msrp/contracts/events';
import { MatchersV3, MessageConsumerPact } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { receiveAccountEvent } from '../../src/application/receive-event.ts';

const { regex, uuid } = MatchersV3;
const ID = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
const pact = new MessageConsumerPact({
  consumer: 'complaint-service',
  provider: 'identity-service-events',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
const envelope = {
  eventId: uuid(ID),
  occurredAt: regex('\\d{4}-\\d{2}-\\d{2}T[\\d:.]+Z', '2026-12-25T11:00:00.000Z'),
  correlationId: uuid(ID),
};

test('PRV-07: citizen.deleted.v1 unlinks the complaints of that account', async () => {
  await pact
    .given('a resident has deleted the account')
    .expectsToReceive('a deleted account')
    .withContent({ ...envelope, type: 'citizen.deleted.v1', data: { citizenId: uuid(ID) } })
    .verify(async ({ contents }) => {
      const calls: unknown[] = [];
      await receiveAccountEvent(parseEvent(contents), {
        eraseCitizen: (...args) => Promise.resolve(void calls.push(args)),
      });
      expect(calls).toEqual([[ID, ID]]);
    });
});
