import type { DomainEvent } from '@msrp/contracts/events';
import { expect, test } from 'vitest';
import { emailFor, isPastRetryLimit, nextAttemptAt, type Delivery } from './delivery.ts';

const ID = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
const REFERENCE = '0b9d2a0e-6f0e-4b3a-8f0e-0d3c1b2a4f55';
const CREATED = new Date('2026-12-24T12:00:00Z');
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const after = (ms: number) => new Date(CREATED.getTime() + ms);
const delivery = (attempts: number): Delivery => ({
  eventId: ID,
  correlationId: ID,
  kind: 'password-reset',
  referenceId: REFERENCE,
  attempts,
  createdAt: CREATED,
});
const envelope = { eventId: ID, correlationId: ID, occurredAt: '2026-12-24T12:00:00Z' };

test.each([
  [0, 0, 30_000],
  [1, 30_000, MINUTE],
  [2, 90_000, 2 * MINUTE],
  [3, 210_000, 4 * MINUTE],
  [4, 450_000, 5 * MINUTE],
  [500, HOUR - 1, 5 * MINUTE],
  [15, HOUR, HOUR],
  [20, 5 * HOUR, HOUR],
])(
  'AC-74 NOT-07: after %i earlier attempts, a failure at %i ms waits %i ms',
  (attempts, age, delay) => {
    expect(nextAttemptAt(delivery(attempts), after(age))).toEqual(after(age + delay));
  },
);

test('DF-26: the last attempt is at exactly 24 hours, and a failure then gives up', () => {
  expect(nextAttemptAt(delivery(30), after(24 * HOUR - 1))).toEqual(after(24 * HOUR));
  expect(nextAttemptAt(delivery(31), after(24 * HOUR))).toBeNull();
});

test('DF-26: a retry later than 24 hours is not made, but a first attempt is', () => {
  expect(isPastRetryLimit(delivery(1), after(24 * HOUR))).toBe(false);
  expect(isPastRetryLimit(delivery(1), after(24 * HOUR + 1))).toBe(true);
  expect(isPastRetryLimit(delivery(0), after(48 * HOUR))).toBe(false);
});

test.each<[string, DomainEvent, ReturnType<typeof emailFor>]>([
  [
    'an email request',
    {
      ...envelope,
      type: 'identity.email-requested.v1',
      data: { emailRequestId: REFERENCE, kind: 'account-exists' },
    },
    { kind: 'account-exists', referenceId: REFERENCE },
  ],
  [
    'an approval',
    {
      ...envelope,
      type: 'staff.access-decided.v1',
      data: { accessRequestId: REFERENCE, decision: 'APPROVED' },
    },
    { kind: 'staff-access-approved', referenceId: REFERENCE },
  ],
  [
    'a rejection',
    {
      ...envelope,
      type: 'staff.access-decided.v1',
      data: { accessRequestId: REFERENCE, decision: 'REJECTED' },
    },
    { kind: 'staff-access-rejected', referenceId: REFERENCE },
  ],
  [
    'an event without an email',
    { ...envelope, type: 'staff.blocked.v1', data: { staffId: REFERENCE } },
    null,
  ],
])('NOT-05: the email for %s', (_name, event, expected) => {
  expect(emailFor(event)).toEqual(expected);
});
