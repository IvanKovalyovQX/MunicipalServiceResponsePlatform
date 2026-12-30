import { fileURLToPath } from 'node:url';
import { MatchersV3, MessageConsumerPact } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { toComplaintEvent } from '../../src/application/read-history.ts';
import { applyEvent } from '../../src/domain/complaint-facts.ts';

const { integer, regex, uuid } = MatchersV3;
const ID = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
const TIME = '2026-12-24T11:00:00.000Z';
const time = regex('\\d{4}-\\d{2}-\\d{2}T[\\d:.]+Z', TIME);
// Pact cannot keep messages and HTTP calls of one pair in the same file, hence the provider name.
const pact = new MessageConsumerPact({
  consumer: 'analytics-service',
  provider: 'complaint-service-events',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
const place = {
  ...{ complaintId: uuid(ID), cityId: uuid(ID), districtId: uuid(ID) },
  ...{ categoryId: uuid(ID), unitId: uuid(ID) },
};
const changed = { ...place, version: integer(2) };
const round = { slaStartedAt: time, dueAt: time };

test.each([
  ['a submitted complaint', 'complaint.created.v1', place, { state: 'OPEN' }, 0],
  ['a taken complaint', 'complaint.taken.v1', changed, { state: 'IN_PROGRESS' }, 0],
  ['a returned complaint', 'complaint.released.v1', changed, { state: 'OPEN' }, 0],
  ['a transferred complaint', 'complaint.transferred.v1', changed, { state: 'OPEN' }, 0],
  [
    ...(['a rejected complaint', 'complaint.rejected.v1'] as const),
    { ...changed, reasonCode: regex('[A-Z0-9_]+', 'DUPLICATE') },
    ...([{ state: 'REJECTED', rejectedUnitId: ID }, 0] as const),
  ],
  [
    ...(['a closed complaint', 'complaint.closed.v1'] as const),
    { ...changed, ...round, resolutionNo: integer(1), closedAt: time },
    ...([{ state: 'CLOSED' }, 1] as const),
  ],
  [
    ...(['a reopened complaint', 'complaint.reopened.v1'] as const),
    { ...changed, ...round, resolutionNo: integer(1), closedAt: time },
    ...([{ state: 'OPEN', reopenedVersion: 2 }, 1] as const),
  ],
  [
    ...(['an overdue complaint', 'complaint.overdue.v1'] as const),
    { ...changed, ...round },
    ...([{ state: null, overdueVersion: 2 }, 0] as const),
  ],
])('stage2-facts ANL-08: %s', async (name, type, data, expected, closings) => {
  await pact
    .given('complaints are handled')
    .expectsToReceive(name)
    .withContent({ eventId: uuid(ID), occurredAt: time, correlationId: uuid(ID), type, data })
    .verify(({ contents }) => {
      const facts = applyEvent(undefined, toComplaintEvent(contents));
      expect(facts.complaint).toMatchObject({ complaintId: ID, unitId: ID, ...expected });
      expect(facts.closings).toHaveLength(closings);
      return Promise.resolve();
    });
});
