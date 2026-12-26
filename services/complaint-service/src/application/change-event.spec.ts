import { parseEvent } from '@msrp/contracts/events';
import { expect, test } from 'vitest';
import { AUTHOR, at, complaint, NOW, SETTINGS } from '../domain/fixtures.ts';
import { addHours } from '../domain/settings.ts';
import { markOverdue, transition } from '../domain/transitions.ts';
import { toChangeEvent } from './change-event.ts';

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';

test('stage1-moderation AC-17 LIF-10: a reopening tells of the closing, never why or who', () => {
  const ids = { id: ID, cityId: ID, districtId: ID, categoryId: ID, unitId: ID };
  const closed = complaint('CLOSED', { ...ids, resolutionNo: 2 });
  const now = addHours(NOW, 5);
  const change = transition(
    closed,
    { action: 'reopen', reason: 'MARKER' },
    { actor: AUTHOR, expectedVersion: 3, settings: SETTINGS, clock: at(now) },
  );
  const event = toChangeEvent(change);
  expect(event).toEqual({
    type: 'complaint.reopened.v1',
    data: {
      ...{ complaintId: ID, cityId: ID, districtId: ID, categoryId: ID, unitId: ID, version: 4 },
      ...{ resolutionNo: 2, closedAt: NOW.toISOString(), slaStartedAt: now.toISOString() },
      dueAt: addHours(now, SETTINGS.resolutionHours).toISOString(),
    },
  });
  const envelope = { eventId: ID, correlationId: ID, occurredAt: now.toISOString() };
  expect(() => parseEvent({ ...envelope, ...event })).not.toThrow();
});

test('stage1-deadline AC-03 SLA-02: a passed deadline tells of the place and the times only', () => {
  const ids = { id: ID, cityId: ID, districtId: ID, categoryId: ID, unitId: ID };
  const envelope = { eventId: ID, correlationId: ID, occurredAt: NOW.toISOString() };
  for (const unitId of [ID, null]) {
    // Also after a reopening, when it has the number of a resolution.
    const late = complaint('OPEN', { ...ids, unitId, resolutionNo: 2, description: 'MARKER-4471' });
    const change = markOverdue(late, at(late.dueAt));
    if (!change) throw new Error('Not overdue');
    const event = toChangeEvent(change);
    expect(event).toEqual({
      type: 'complaint.overdue.v1',
      data: {
        ...{ complaintId: ID, cityId: ID, districtId: ID, categoryId: ID, unitId, version: 3 },
        ...{ slaStartedAt: late.slaStartedAt.toISOString(), dueAt: late.dueAt.toISOString() },
      },
    });
    expect(() => parseEvent({ ...envelope, ...event })).not.toThrow();
  }
});
