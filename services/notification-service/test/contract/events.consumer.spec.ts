import { fileURLToPath } from 'node:url';
import { MatchersV3, MessageConsumerPact } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { parseEvent } from '@msrp/contracts/events';
import type { NewComplaintNotice, NewDelivery } from '../../src/application/ports.ts';
import {
  receiveAccountEvent,
  receiveComplaintEvent,
} from '../../src/application/receive-complaint-event.ts';
import { receiveEvent } from '../../src/application/receive-event.ts';
import { receiveThresholdEvent } from '../../src/application/receive-threshold-event.ts';
import type { NewThresholdNotice } from '../../src/application/threshold-ports.ts';

const { integer, regex, uuid } = MatchersV3;
const ID = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
const NOW = new Date('2026-12-24T12:00:00Z');
// Pact cannot keep messages and HTTP calls of one pair in the same file, hence the provider name.
const pactWith = (provider: string) =>
  new MessageConsumerPact({
    consumer: 'notification-service',
    provider,
    dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
    logLevel: 'warn',
  });
const pact = pactWith('identity-service-events');
const complaintPact = pactWith('complaint-service-events');
const analyticsPact = pactWith('analytics-service-events');
const time = regex('\\d{4}-\\d{2}-\\d{2}T[\\d:.]+Z', '2026-12-24T11:00:00.000Z');
const envelope = {
  eventId: uuid(ID),
  occurredAt: time,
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

/** Runs the real handlers, which check the whole event, and returns what they asked to save. */
async function receiveAboutComplaint(content: unknown) {
  const added: NewComplaintNotice[] = [];
  const forgotten: string[] = [];
  const store = {
    add: (notice: NewComplaintNotice) => Promise.resolve(void added.push(notice)),
    forget: (residentId: string) => Promise.resolve(void forgotten.push(residentId)),
    nextNotice: () => Promise.resolve(false),
    nextDelivery: () => Promise.resolve(false),
  };
  const event = parseEvent(content);
  if (event.type === 'citizen.deleted.v1') await receiveAccountEvent(event, store);
  else await receiveComplaintEvent(event, store, { now: () => NOW });
  return { added, forgotten };
}

test('stage1-emails PRV-07 D-06: citizen.deleted.v1', async () => {
  await pact
    .given('a resident has deleted the account')
    .expectsToReceive('a deleted account')
    .withContent({ ...envelope, type: 'citizen.deleted.v1', data: { citizenId: uuid(ID) } })
    .verify(async ({ contents }) => {
      expect(await receiveAboutComplaint(contents)).toEqual({ added: [], forgotten: [ID] });
    });
});

const place = {
  ...{ complaintId: uuid(ID), cityId: uuid(ID), districtId: uuid(ID) },
  ...{ categoryId: uuid(ID), unitId: uuid(ID) },
};
test.each([
  ['a submitted complaint', 'complaint.created.v1', place, 'received', null],
  [
    ...(['a closed complaint', 'complaint.closed.v1'] as const),
    {
      ...{ ...place, version: integer(3), resolutionNo: integer(1) },
      ...{ slaStartedAt: time, dueAt: time, closedAt: time },
    },
    ...(['closed', 1] as const),
  ],
  [
    ...(['a rejected complaint', 'complaint.rejected.v1'] as const),
    { ...place, version: integer(2), reasonCode: regex('[A-Z0-9_]+', 'DUPLICATE') },
    ...(['rejected', null] as const),
  ],
])('stage1-emails NOT-01 NOT-02 NOT-03: %s', async (name, type, data, kind, resolutionNo) => {
  await complaintPact
    .given('complaints are handled')
    .expectsToReceive(name)
    .withContent({ ...envelope, type, data })
    .verify(async ({ contents }) => {
      const { added } = await receiveAboutComplaint(contents);
      expect(added).toEqual([
        { kind, complaintId: ID, resolutionNo, eventId: ID, correlationId: ID, createdAt: NOW },
      ]);
    });
});

test('stage2-threshold-email AC-08 ANL-05 D-10: threshold.exceeded.v1', async () => {
  const place = {
    cityId: uuid(ID),
    districtId: uuid(ID),
    departmentId: uuid(ID),
    unitId: uuid(ID),
  };
  const figures = { active: integer(4), overdue: integer(1), thresholdPercent: integer(20) };
  await analyticsPact
    .given('a unit is above its threshold')
    .expectsToReceive('a unit above its threshold')
    .withContent({ ...envelope, type: 'threshold.exceeded.v1', data: { ...place, ...figures } })
    .verify(async ({ contents }) => {
      const added: NewThresholdNotice[] = [];
      const add = (notice: NewThresholdNotice) => Promise.resolve(void added.push(notice));
      await receiveThresholdEvent(parseEvent(contents), { add }, { now: () => NOW });
      expect(added).toEqual([
        {
          ...{ eventId: ID, correlationId: ID, cityId: ID, unitId: ID, createdAt: NOW },
          ...{ active: 4, overdue: 1, thresholdPercent: 20 },
        },
      ]);
    });
});
