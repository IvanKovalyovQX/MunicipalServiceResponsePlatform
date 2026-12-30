import { fileURLToPath } from 'node:url';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { toComplaintEvent } from '../../src/application/read-history.ts';
import { HttpHistory } from '../../src/infrastructure/http-history.ts';

const { eachLike, regex, string, uuid } = MatchersV3;
const ID = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
const path = '/internal/events/complaints';
// The provider test replaces the example credential with its own.
const headers = { 'x-msrp-service-token': string('contract-example') };
const pact = new PactV3({
  consumer: 'analytics-service',
  provider: 'complaint-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});

test('stage2-facts AC-03 (contract only) D-15: the last page of the history', async () => {
  pact
    .given('one complaint was submitted')
    .uponReceiving('a request for the history of complaints')
    .withRequest({ method: 'GET', path, query: { limit: '500' }, headers })
    .willRespondWith({
      status: 200,
      headers: { 'Content-Type': regex('application/json.*', 'application/json') },
      body: {
        events: eachLike({
          ...{ eventId: uuid(ID), type: 'complaint.created.v1', correlationId: uuid(ID) },
          occurredAt: regex('\\d{4}-\\d{2}-\\d{2}T[\\d:.]+Z', '2026-12-24T11:00:00.000Z'),
          data: {
            ...{ complaintId: uuid(ID), cityId: uuid(ID), districtId: uuid(ID) },
            ...{ categoryId: uuid(ID), unitId: uuid(ID) },
          },
        }),
        next: null,
      },
    });
  await pact.executeTest(async ({ url }) => {
    const { events, next } = await new HttpHistory(url, 'contract-example').page(null);
    expect(next).toBeNull();
    expect(events.map(toComplaintEvent)).toMatchObject([{ data: { complaintId: ID } }]);
  });
});
