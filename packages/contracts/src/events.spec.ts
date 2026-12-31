import { expect, test } from 'vitest';
import {
  ANALYTICS_COMPLAINTS_QUEUE,
  COMPLAINT_ACCOUNTS_QUEUE,
  COMPLAINT_MEDIA_QUEUE,
  COMPLAINT_STAFF_QUEUE,
  EVENT_TYPES,
  eventDataSchemas,
  InvalidEventError,
  MEDIA_QUEUE,
  NOTIFICATION_ACCOUNTS_QUEUE,
  NOTIFICATION_COMPLAINTS_QUEUE,
  NOTIFICATION_QUEUE,
  NOTIFICATION_THRESHOLDS_QUEUE,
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
const place = { ...created, version: 2 };
const TIME = '2026-12-24T11:00:00.000Z';
const closed = { ...place, resolutionNo: 1, slaStartedAt: TIME, dueAt: TIME, closedAt: TIME };
const overdue = { ...place, version: 1, slaStartedAt: TIME, dueAt: TIME };
const above = {
  ...{ cityId: ID, districtId: ID, departmentId: ID, unitId: ID },
  ...{ active: 4, overdue: 1, thresholdPercent: 20 },
};
const access = {
  ...{ staffId: ID, revision: 2, active: true, role: 'EXECUTOR', cityId: ID, unitIds: [ID] },
};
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
  event('staff.access-changed.v1', access),
  event('staff.access-changed.v1', {
    ...access,
    role: 'PLATFORM_ADMIN',
    cityId: null,
    unitIds: [],
  }),
  event('complaint.taken.v1', place),
  event('complaint.released.v1', place),
  event('complaint.transferred.v1', place),
  event('complaint.rejected.v1', { ...place, reasonCode: 'SPAM' }),
  event('complaint.closed.v1', closed),
  event('complaint.reopened.v1', closed),
  event('complaint.overdue.v1', overdue),
  event('complaint.overdue.v1', { ...overdue, unitId: null }),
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
  ['a name in an access change', event('staff.access-changed.v1', { ...access, name: 'Name' })],
  [
    'an access change without its revision',
    event('staff.access-changed.v1', { ...access, revision: undefined }),
  ],
  [
    'a unit that is no ID',
    event('staff.access-changed.v1', { ...access, unitIds: ['a@example.test'] }),
  ],
  ['who took a complaint', event('complaint.taken.v1', { ...place, assigneeId: ID })],
  ['the comment of a transfer', event('complaint.transferred.v1', { ...place, comment: 'text' })],
  ['a rejection in words', event('complaint.rejected.v1', { ...place, reasonCode: 'It is spam' })],
  [
    'the comment of a rejection',
    event('complaint.rejected.v1', { ...place, reasonCode: 'SPAM', comment: 'text' }),
  ],
  [
    'the evidence of a closing',
    event('complaint.closed.v1', { ...closed, evidenceMediaIds: [ID] }),
  ],
  ['the reason of a reopening', event('complaint.reopened.v1', { ...closed, reason: 'text' })],
  [
    'a number too large to store',
    event('complaint.closed.v1', { ...closed, resolutionNo: 2 ** 31 }),
  ],
  ['who reopened', event('complaint.reopened.v1', { ...closed, citizenId: ID })],
  [
    'the number of a resolution when a deadline passes',
    event('complaint.overdue.v1', { ...overdue, resolutionNo: 1 }),
  ],
  ['who is late', event('complaint.overdue.v1', { ...overdue, assigneeId: ID })],
  ['the text of a late complaint', event('complaint.overdue.v1', { ...overdue, description: 'x' })],
  [
    'a late complaint without its deadline',
    event('complaint.overdue.v1', { ...overdue, dueAt: undefined }),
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

interface ValueSchema {
  readonly enum?: readonly string[];
  readonly pattern?: string;
  readonly type?: string | readonly string[];
  readonly items?: ValueSchema;
}
/** Free text is the only thing that a closed schema of these kinds cannot hold. */
const isFixed = (schema: ValueSchema): boolean =>
  schema.enum !== undefined ||
  schema.pattern !== undefined ||
  schema.type === 'integer' ||
  schema.type === 'boolean' ||
  (schema.type === 'array' && schema.items !== undefined && isFixed(schema.items));

test('invariant 8: event data has only IDs and fixed values', () => {
  expect(isFixed({ type: 'string' })).toBe(false);
  expect(isFixed({ type: 'array', items: { type: 'string' } })).toBe(false);
  for (const type of EVENT_TYPES) {
    const { properties } = eventDataSchemas[type] as { properties: Record<string, ValueSchema> };
    for (const [name, property] of Object.entries(properties)) {
      expect(isFixed(property), `${type} ${name}`).toBe(true);
    }
  }
});

test('stage2-threshold-state AC-08 (the schema) ANL-05 ANL-07 invariant 8: seven fields say which unit is above', () => {
  const type = 'threshold.exceeded.v1';
  for (const data of [above, { ...above, thresholdPercent: 1 }, { ...above, overdue: 4 }]) {
    expect(parseEvent(event(type, data))).toEqual(event(type, data));
  }
  for (const wrong of [
    ...[{ name: 'Roads' }, { active: 0 }, { overdue: 0 }, { unitId: 'a@example.test' }],
    ...[{ unitId: null }, { thresholdPercent: 0 }, { thresholdPercent: 100 }],
    ...[{ thresholdPercent: 19.5 }, { departmentId: undefined }],
  ]) {
    const refused = () => parseEvent(event(type, { ...above, ...wrong }));
    expect(refused, JSON.stringify(wrong)).toThrow(InvalidEventError);
  }
});

/** A changed snapshot means a changed contract: add a new event version instead. */
test('event schemas are unchanged', () => {
  expect(eventDataSchemas).toMatchSnapshot();
});

// Replaces AC-48 of stage1-complaints (stage1-emails D-02).
test('stage1-emails D-16 stage2-facts D-02: two queues take complaint events, and each has its own dead letters', () => {
  const queues = [
    NOTIFICATION_QUEUE,
    MEDIA_QUEUE,
    COMPLAINT_ACCOUNTS_QUEUE,
    COMPLAINT_MEDIA_QUEUE,
    COMPLAINT_STAFF_QUEUE,
    NOTIFICATION_COMPLAINTS_QUEUE,
    NOTIFICATION_ACCOUNTS_QUEUE,
    ANALYTICS_COMPLAINTS_QUEUE,
    NOTIFICATION_THRESHOLDS_QUEUE,
  ] as const;
  const takers = queues.filter(({ bindings }) =>
    bindings.some((type: string) => type.startsWith('complaint.')),
  );
  expect(takers).toEqual([NOTIFICATION_COMPLAINTS_QUEUE, ANALYTICS_COMPLAINTS_QUEUE]);
  const all = Object.keys(eventDataSchemas).filter((type) => type.startsWith('complaint.'));
  expect(all).toHaveLength(8);
  expect([...ANALYTICS_COMPLAINTS_QUEUE.bindings].sort()).toEqual(all.sort());
  // D-18: a limit would drop events, or refuse those of the emails too. Later it cannot be changed.
  expect(ANALYTICS_COMPLAINTS_QUEUE.arguments).toEqual({
    ...NOTIFICATION_COMPLAINTS_QUEUE.arguments,
    'x-dead-letter-routing-key': ANALYTICS_COMPLAINTS_QUEUE.deadLetterName,
  });
  expect(Object.keys(ANALYTICS_COMPLAINTS_QUEUE.arguments).join()).not.toMatch(/length|overflow/);
  expect(NOTIFICATION_COMPLAINTS_QUEUE.bindings).toEqual([
    'complaint.created.v1',
    'complaint.closed.v1',
    'complaint.rejected.v1',
  ]);
  expect(NOTIFICATION_ACCOUNTS_QUEUE.bindings).toEqual(['citizen.deleted.v1']);
  expect(NOTIFICATION_QUEUE.bindings).toEqual([
    'identity.email-requested.v1',
    'staff.access-decided.v1',
  ]);
  expect(COMPLAINT_ACCOUNTS_QUEUE.bindings).toEqual(['citizen.deleted.v1']);
  expect(COMPLAINT_MEDIA_QUEUE.bindings).toEqual(['media.ready.v1', 'media.failed.v1']);
  expect(COMPLAINT_STAFF_QUEUE.bindings).toEqual(['staff.access-changed.v1']);
  expect(queues.map(({ deadLetterName }) => deadLetterName)).toEqual(
    queues.map(({ name }) => `${name}.dlq`),
  );
});

test('stage2-threshold-email AC-08 D-10: the emails to controllers have a queue of their own', () => {
  expect(NOTIFICATION_THRESHOLDS_QUEUE).toEqual({
    ...{ name: 'notification.thresholds', deadLetterName: 'notification.thresholds.dlq' },
    bindings: ['threshold.exceeded.v1'],
    arguments: {
      ...NOTIFICATION_COMPLAINTS_QUEUE.arguments,
      'x-dead-letter-routing-key': 'notification.thresholds.dlq',
    },
    deadLetterArguments: NOTIFICATION_COMPLAINTS_QUEUE.deadLetterArguments,
  });
});

test('stage2-facts-backup AC-10 (accounts only): a deletion is never refused for its time', () => {
  // Only the statistics refuse impossible times. An account must be forgotten in any case.
  for (const occurredAt of ['2026-02-30T00:00:00Z', '2026-13-01T00:00:00Z']) {
    const deleted = event('citizen.deleted.v1', { citizenId: ID }, { occurredAt });
    expect(parseEvent(deleted)).toEqual(deleted);
  }
});
