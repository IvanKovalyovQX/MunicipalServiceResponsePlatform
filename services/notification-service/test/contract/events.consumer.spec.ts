import { fileURLToPath } from 'node:url';
import { MatchersV3, MessageConsumerPact } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import type { NewDelivery } from '../../src/application/ports.ts';
import { receiveEvent } from '../../src/application/receive-event.ts';

const { regex, uuid } = MatchersV3;
const ID = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
const NOW = new Date('2026-12-24T12:00:00Z');
// Pact cannot keep messages and HTTP calls of one pair in the same file, hence the provider name.
const pact = new MessageConsumerPact({
  consumer: 'notification-service',
  provider: 'identity-service-events',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
const envelope = {
  eventId: uuid(ID),
  occurredAt: regex('\\d{4}-\\d{2}-\\d{2}T[\\d:.]+Z', '2026-12-24T11:00:00.000Z'),
  correlationId: uuid(ID),
};

/** Runs the real handler and returns what it saved. */
async function receive(content: unknown): Promise<NewDelivery[]> {
  const added: NewDelivery[] = [];
  await receiveEvent(
    Buffer.from(JSON.stringify(content)),
    {
      add: (delivery) => Promise.resolve(void added.push(delivery)),
      handleNextDue: () => Promise.resolve(false),
      ping: () => Promise.resolve(),
    },
    { now: () => NOW },
  );
  return added;
}

test('NOT-07: identity.email-requested.v1', async () => {
  await pact
    .given('a resident has registered')
    .expectsToReceive('an email request')
    .withContent({
      ...envelope,
      type: 'identity.email-requested.v1',
      data: {
        emailRequestId: uuid(ID),
        kind: regex(
          'email-confirmation|account-exists|password-reset|staff-account-exists|staff-request-pending|staff-password-reset',
          'email-confirmation',
        ),
      },
    })
    .verify(async ({ contents }) => {
      expect(await receive(contents)).toMatchObject([
        { kind: 'email-confirmation', referenceId: ID },
      ]);
    });
});

test('AC-36 NOT-05: staff.access-decided.v1', async () => {
  await pact
    .given('an access request has been decided')
    .expectsToReceive('an access decision')
    .withContent({
      ...envelope,
      type: 'staff.access-decided.v1',
      data: { accessRequestId: uuid(ID), decision: regex('APPROVED|REJECTED', 'REJECTED') },
    })
    .verify(async ({ contents }) => {
      expect(await receive(contents)).toMatchObject([
        { kind: 'staff-access-rejected', referenceId: ID },
      ]);
    });
});
