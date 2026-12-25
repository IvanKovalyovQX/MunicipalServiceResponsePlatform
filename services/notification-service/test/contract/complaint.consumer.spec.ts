import { fileURLToPath } from 'node:url';
import type { ComplaintResult } from '@msrp/contracts/internal';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { ComplaintClient } from '../../src/infrastructure/complaint-clients.ts';

const { eachLike, integer, regex, string, uuid } = MatchersV3;
const COMPLAINT = '5d1f3c52-9b7e-4c52-8a52-7f6a0e1b2c01';
const AUTHOR = '5d1f3c52-9b7e-4c52-8a52-7f6a0e1b2c02';
const FOLLOWER = '5d1f3c52-9b7e-4c52-8a52-7f6a0e1b2c03';
const CORRELATION = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
const IDS = { complaint: COMPLAINT, author: AUTHOR, follower: FOLLOWER };
const TIME = '2026-12-24T22:30:00.000Z';
const pact = new PactV3({
  consumer: 'notification-service',
  provider: 'complaint-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
// The provider test replaces the example credential with its own.
const headers = {
  'x-msrp-service-token': string('contract-example'),
  'x-correlation-id': regex('[0-9a-f-]{36}', CORRELATION),
};
const json = { 'Content-Type': regex('application/json.*', 'application/json') };
const name = { uk: string('Назва'), en: string('Name') };
const plain = { uk: 'Назва', en: 'Name' };
const time = regex('\\d{4}-\\d{2}-\\d{2}T[\\d:.]+Z', TIME);
const common = { category: name, submittedAt: time, timeZone: string('Europe/Kyiv') };
const seen = { category: plain, submittedAt: TIME, timeZone: 'Europe/Kyiv' };

const deliveryOf = (kind: ComplaintResult, residentId: string) => ({
  ...{ id: CORRELATION, eventId: CORRELATION, correlationId: CORRELATION, attempts: 0 },
  ...{ kind, complaintId: COMPLAINT, resolutionNo: kind === 'closed' ? 1 : null, residentId },
  createdAt: new Date('2026-12-24T12:00:00Z'),
});
const client = (baseUrl: string) => new ComplaintClient({ baseUrl, token: 'contract-example' });
const listPath = `/internal/complaints/${COMPLAINT}/recipients`;
const closed = { event: 'closed', resolutionNo: '1' };

test('AC-02 NOT-02: the recipients of a closing', async () => {
  pact
    .given('a closed complaint has a follower', IDS)
    .uponReceiving('a request for the recipients of a closing')
    .withRequest({ method: 'GET', path: listPath, query: closed, headers })
    .willRespondWith({
      status: 200,
      headers: json,
      body: {
        recipients: eachLike({
          residentId: uuid(AUTHOR),
          role: regex('AUTHOR|SUBSCRIBER', 'AUTHOR'),
        }),
      },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await client(url).recipients(deliveryOf('closed', AUTHOR))).toEqual([AUTHOR]);
  });
});

test('AC-06 D-04: a closing that was undone has no recipients', async () => {
  pact
    .given('the closing of the complaint was undone', IDS)
    .uponReceiving('a request for the recipients of an undone closing')
    .withRequest({ method: 'GET', path: listPath, query: closed, headers })
    .willRespondWith({ status: 410 });
  await pact.executeTest(async ({ url }) => {
    expect(await client(url).recipients(deliveryOf('closed', AUTHOR))).toBeNull();
  });
});

test('AC-02 D-05: what the author of a closed complaint is told', async () => {
  pact
    .given('a closed complaint has a follower', IDS)
    .uponReceiving('a request for the email of an author about a closing')
    .withRequest({ method: 'GET', path: `${listPath}/${AUTHOR}`, query: closed, headers })
    .willRespondWith({
      status: 200,
      headers: json,
      body: {
        ...{ role: 'AUTHOR', ...common, number: integer(100001), closedAt: time },
        object: { title: name, detail: name },
      },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await client(url).email(deliveryOf('closed', AUTHOR))).toEqual({
      ...{ role: 'AUTHOR', ...seen, number: 100001, closedAt: TIME },
      object: { title: plain, detail: plain },
    });
  });
});

test('AC-03 D-05: what a follower of a rejected complaint is told', async () => {
  pact
    .given('a rejected complaint has a follower', IDS)
    .uponReceiving('a request for the email of a follower about a rejection')
    .withRequest({
      ...{ method: 'GET', path: `${listPath}/${FOLLOWER}`, headers },
      query: { event: 'rejected' },
    })
    .willRespondWith({
      status: 200,
      headers: json,
      body: { role: 'SUBSCRIBER', ...common, rejectedAt: time, reason: name },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await client(url).email(deliveryOf('rejected', FOLLOWER))).toEqual({
      ...{ role: 'SUBSCRIBER', ...seen, rejectedAt: TIME, reason: plain },
    });
  });
});

test('AC-05 CMP-06: nothing for a resident who does not follow', async () => {
  pact
    .given('nobody follows the closed complaint', IDS)
    .uponReceiving('a request for the email of somebody who does not follow')
    .withRequest({ method: 'GET', path: `${listPath}/${FOLLOWER}`, query: closed, headers })
    .willRespondWith({ status: 410 });
  await pact.executeTest(async ({ url }) => {
    expect(await client(url).email(deliveryOf('closed', FOLLOWER))).toBeNull();
  });
});
