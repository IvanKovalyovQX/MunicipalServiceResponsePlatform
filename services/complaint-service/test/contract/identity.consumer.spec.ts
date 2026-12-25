import { fileURLToPath } from 'node:url';
import { parseEvent } from '@msrp/contracts/events';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { MatchersV3, MessageConsumerPact, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { receiveAccountEvent, receiveStaffEvent } from '../../src/application/receive-event.ts';
import { HttpIdentity } from '../../src/infrastructure/http-identity.ts';

const { boolean, eachLike, integer, regex, string, uuid } = MatchersV3;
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

test('STF-06: staff.access-changed.v1 tells the whole access of a person', async () => {
  const cityId = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
  const unitId = '0d6f2f3e-52c5-4c0a-9d55-3f5a5b7a1c01';
  await pact
    .given('a staff member has been blocked')
    .expectsToReceive('a changed access')
    .withContent({
      ...{ ...envelope, type: 'staff.access-changed.v1' },
      data: {
        ...{ staffId: uuid(ID), revision: integer(2), active: boolean(false) },
        ...{ role: string('EXECUTOR'), cityId: uuid(cityId), unitIds: eachLike(uuid(unitId)) },
      },
    })
    .verify(async ({ contents }) => {
      const calls: unknown[] = [];
      const store = {
        applyAccess: (...[event, access]: unknown[]) => {
          calls.push(event, access);
          return Promise.resolve(0);
        },
      };
      await receiveStaffEvent(parseEvent(contents), store, { now: () => new Date() });
      expect(calls).toEqual([
        expect.objectContaining({ id: ID, correlationId: ID }),
        {
          ...{ staffId: ID, revision: 2, active: false, role: 'EXECUTOR' },
          ...{ cityId, unitIds: [unitId] },
        },
      ]);
    });
});

test('LIF-10 D-08: asks for the names of staff', async () => {
  const token = 'contract-example';
  const http = new PactV3({
    consumer: 'complaint-service',
    provider: 'identity-service',
    dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
    logLevel: 'warn',
  });
  http
    .given('a staff member exists', { id: ID })
    .uponReceiving('a request for names of staff')
    .withRequest({
      ...{ method: 'POST', path: '/internal/staff/names', body: { ids: [ID] } },
      headers: { [SERVICE_TOKEN_HEADER]: string(token), 'Content-Type': 'application/json' },
    })
    .willRespondWith({
      status: 200,
      headers: { 'Content-Type': regex('application/json.*', 'application/json') },
      body: { items: eachLike({ id: string(ID), name: string('Olena Shevchenko') }) },
    });
  await http.executeTest(async ({ url }) => {
    const names = await new HttpIdentity(url, token).staffNames([ID], 5_000);
    expect(names).toEqual(new Map([[ID, 'Olena Shevchenko']]));
  });
});
