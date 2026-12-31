import { EVENT_TYPES } from '@msrp/contracts/events';
import { expect, test } from 'vitest';
import { dataEventsFrom, emailsFrom, KNOWN_EVENTS, typesOf } from './event-window.ts';

test('AC-06 AC-07 P-3 stage2-threshold-state AC-10 (the event) D-11: every type of event has its treatment', () => {
  expect([...KNOWN_EVENTS].sort()).toEqual([...EVENT_TYPES].sort());
  expect(typesOf('ALWAYS')).toEqual(['citizen.deleted.v1']);
  expect(typesOf('DATA')).toEqual(['media.ready.v1', 'media.failed.v1', 'staff.access-changed.v1']);
  expect(typesOf('EMAIL')).toEqual([
    'identity.email-requested.v1',
    'staff.access-decided.v1',
    'complaint.created.v1',
    'complaint.closed.v1',
    'complaint.rejected.v1',
    'threshold.exceeded.v1',
  ]);
});

test('AC-06 AC-07 P-2 P-3: changes count from the first snapshot, emails from the restore', () => {
  const time = new Date('2026-12-27T10:00:00.500Z');
  const dayBefore = new Date('2026-12-26T10:00:00.500Z');
  expect(dataEventsFrom(time)).toEqual(dayBefore);
  expect(emailsFrom(time)).toEqual(dayBefore);
});
