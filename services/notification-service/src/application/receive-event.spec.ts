import { InvalidEventError } from '@msrp/contracts/events';
import { expect, test } from 'vitest';
import type { DeliveryStore, NewDelivery } from './ports.ts';
import { eventIdOf, receiveEvent } from './receive-event.ts';

const ID = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
const NOW = new Date('2026-12-24T12:00:00Z');
const clock = { now: () => NOW };
const event = {
  eventId: ID,
  type: 'identity.email-requested.v1',
  occurredAt: '2026-12-24T11:00:00Z',
  correlationId: ID,
  data: { emailRequestId: ID, kind: 'password-reset' },
};
const buffer = (value: unknown) => Buffer.from(JSON.stringify(value));

function recordingStore() {
  const added: NewDelivery[] = [];
  const store: DeliveryStore = {
    add: (delivery) => {
      added.push(delivery);
      return Promise.resolve();
    },
    handleNextDue: () => Promise.resolve(false),
    ping: () => Promise.resolve(),
  };
  return { added, store };
}

test('NOT-07: saves IDs and the kind of the email', async () => {
  const { added, store } = recordingStore();
  await receiveEvent(buffer(event), store, clock);
  expect(added).toEqual([
    { eventId: ID, correlationId: ID, kind: 'password-reset', referenceId: ID, createdAt: NOW },
  ]);
});

test.each<[string, Buffer, string]>([
  ['text', Buffer.from('a@example.test'), 'not JSON'],
  ['an unknown version', buffer({ ...event, type: 'x.v99' }), 'unknown type or version'],
  [
    'an event without an email',
    buffer({ ...event, type: 'staff.blocked.v1', data: { staffId: ID } }),
    'no email for this type',
  ],
])('AC-NFR-13: refuses %s before touching the table', async (_name, content, reason) => {
  const { added, store } = recordingStore();
  const error: unknown = await receiveEvent(content, store, clock).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(InvalidEventError);
  expect(error).toMatchObject({ reason });
  expect(added).toEqual([]);
});

test('AC-NFR-13: only a real ID is taken from an invalid message', () => {
  expect(eventIdOf(buffer({ ...event, type: 'x.v99' }))).toBe(ID);
  expect(eventIdOf(buffer({ eventId: 'a@example.test' }))).toBeNull();
  expect(eventIdOf(buffer(null))).toBeNull();
  expect(eventIdOf(Buffer.from('{'))).toBeNull();
});
