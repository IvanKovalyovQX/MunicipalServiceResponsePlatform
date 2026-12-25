import { expect, test } from 'vitest';
import {
  COMPLAINT_ACCOUNTS_QUEUE,
  COMPLAINT_MEDIA_QUEUE,
  EVENT_TYPES,
  eventDataSchemas,
  InvalidEventError,
  MEDIA_QUEUE,
  NOTIFICATION_QUEUE,
  parseEvent,
} from './events.ts';

const ID = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
const event = (type: string, data: object, extra: object = {}) => ({
  eventId: ID,
  type,
  occurredAt: '2026-12-24T11:00:00.000Z',
  correlationId: ID,
  data,
  ...extra,
});
const created = { complaintId: ID, cityId: ID, districtId: ID, categoryId: ID, unitId: ID };
const valid = event('staff.blocked.v1', { staffId: ID });

test.each([
  valid,
  event('citizen.deleted.v1', { citizenId: ID }),
  event('media.ready.v1', { mediaId: ID }),
  event('media.failed.v1', { mediaId: ID, reason: 'UNSAFE' }),
  event('staff.access-decided.v1', { accessRequestId: ID, decision: 'APPROVED' }),
  event('identity.email-requested.v1', { emailRequestId: ID, kind: 'password-reset' }),
  event('complaint.created.v1', created),
  event('complaint.created.v1', { ...created, unitId: null }),
])('accepts $type', (value) => {
  expect(parseEvent(value)).toEqual(value);
});

test.each([
  ['an unknown version', { ...valid, type: 'staff.blocked.v99' }],
  ['an email in the data', event('staff.blocked.v1', { staffId: ID, email: 'a@example.test' })],
  ['an email as the ID', event('staff.blocked.v1', { staffId: 'a@example.test' })],
  ['an extra field in the envelope', { ...valid, email: 'a@example.test' }],
  ['a missing event ID', { ...valid, eventId: undefined }],
  ['a reason of its own', event('media.failed.v1', { mediaId: ID, reason: 'Eicar-Test' })],
  ['more than the file', event('media.ready.v1', { mediaId: ID, key: 'x' })],
  ['the author of a complaint', event('complaint.created.v1', { ...created, authorId: ID })],
  [
    'a complaint without its unit',
    event('complaint.created.v1', { ...created, unitId: undefined }),
  ],
  ['text', 'a@example.test'],
  ['null', null],
])('AC-NFR-13: refuses %s without repeating the value', (_name, value) => {
  let error: unknown;
  try {
    parseEvent(value);
  } catch (caught) {
    error = caught;
  }
  expect(error).toBeInstanceOf(InvalidEventError);
  expect((error as Error).message).not.toContain('example.test');
});

test('invariant 8: event data has only IDs and fixed values', () => {
  for (const type of EVENT_TYPES) {
    const { properties } = eventDataSchemas[type] as { properties: Record<string, object> };
    for (const property of Object.values(properties)) {
      expect('enum' in property || 'pattern' in property).toBe(true);
    }
  }
});

/** A changed snapshot means a changed contract: add a new event version instead. */
test('event schemas are unchanged', () => {
  expect(eventDataSchemas).toMatchSnapshot();
});

test('AC-48: complaint events are bound to no queue, and each queue has its own dead letters', () => {
  const queues = [
    NOTIFICATION_QUEUE,
    MEDIA_QUEUE,
    COMPLAINT_ACCOUNTS_QUEUE,
    COMPLAINT_MEDIA_QUEUE,
  ] as const;
  const bindings: readonly string[] = queues.flatMap((queue) => [...queue.bindings]);
  expect(bindings.filter((type) => type.startsWith('complaint.'))).toEqual([]);
  expect(COMPLAINT_ACCOUNTS_QUEUE.bindings).toEqual(['citizen.deleted.v1']);
  expect(COMPLAINT_MEDIA_QUEUE.bindings).toEqual(['media.ready.v1', 'media.failed.v1']);
  expect(queues.map(({ deadLetterName }) => deadLetterName)).toEqual(
    queues.map(({ name }) => `${name}.dlq`),
  );
});
