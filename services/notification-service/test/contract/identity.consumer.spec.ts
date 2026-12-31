import { fileURLToPath } from 'node:url';
import type { EmailTemplate } from '@msrp/contracts/internal';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { ContactClient } from '../../src/infrastructure/complaint-clients.ts';
import { IdentityClient } from '../../src/infrastructure/identity-client.ts';
import { ControllerClient } from '../../src/infrastructure/threshold-clients.ts';

const { eachLike, integer, regex, string, uuid } = MatchersV3;
const REFERENCE = '0b9d2a0e-6f0e-4b3a-8f0e-0d3c1b2a4f55';
const CORRELATION = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
const CITIZEN = 'http://localhost:5173';
const PORTAL = 'http://localhost:5174';
const pact = new PactV3({
  consumer: 'notification-service',
  provider: 'identity-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
// The provider test replaces the example credential with its own.
const headers = {
  'x-msrp-service-token': string('contract-example'),
  'x-correlation-id': regex('[0-9a-f-]{36}', CORRELATION),
};
const json = { 'Content-Type': regex('application/json.*', 'application/json') };
const emailPath = `/internal/email-requests/${REFERENCE}`;
const noticePath = `/internal/access-requests/${REFERENCE}/notice`;
const link = (url: string) => regex('https?://.+', url);

const fetchNotice = (url: string, kind: EmailTemplate) =>
  new IdentityClient({
    baseUrl: url,
    token: 'contract-example',
    linkOrigins: [CITIZEN, PORTAL],
  }).fetch({
    eventId: CORRELATION,
    correlationId: CORRELATION,
    kind,
    referenceId: REFERENCE,
    attempts: 0,
    createdAt: new Date('2026-12-24T12:00:00Z'),
  });

test('NOT-07: an email request that can be sent', async () => {
  pact
    .given('an email confirmation request can be sent', { id: REFERENCE })
    .uponReceiving('a request for the content of an email')
    .withRequest({ method: 'GET', path: emailPath, headers })
    .willRespondWith({
      status: 200,
      headers: json,
      body: {
        template: 'email-confirmation',
        recipient: regex('[^@\\s]+@[^@\\s]+', 'resident@example.test'),
        locale: regex('uk|en', 'uk'),
        links: { primary: link(`${CITIZEN}/confirm-email#t=example`) },
        linkValidHours: integer(24),
      },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await fetchNotice(url, 'email-confirmation')).toEqual({
      template: 'email-confirmation',
      recipient: 'resident@example.test',
      locale: 'uk',
      links: { primary: `${CITIZEN}/confirm-email#t=example` },
      linkValidHours: 24,
    });
  });
});

test('DF-26: a cancelled email request is not sent', async () => {
  pact
    .given('an email request is cancelled', { id: REFERENCE })
    .uponReceiving('a request for the content of a cancelled email')
    .withRequest({ method: 'GET', path: emailPath, headers })
    .willRespondWith({ status: 410 });
  await pact.executeTest(async ({ url }) => {
    expect(await fetchNotice(url, 'email-confirmation')).toBeNull();
  });
});

test('DF-26: an unknown email request is not sent', async () => {
  pact
    .given('the email request does not exist', { id: REFERENCE })
    .uponReceiving('a request for the content of an unknown email')
    .withRequest({ method: 'GET', path: emailPath, headers })
    .willRespondWith({ status: 410 });
  await pact.executeTest(async ({ url }) => {
    expect(await fetchNotice(url, 'email-confirmation')).toBeNull();
  });
});

test('AC-36 NOT-05: a rejected access request', async () => {
  pact
    .given('an access request is rejected with a reason', { id: REFERENCE })
    .uponReceiving('a request for the notice of an access decision')
    .withRequest({ method: 'GET', path: noticePath, headers })
    .willRespondWith({
      status: 200,
      headers: json,
      body: {
        template: 'staff-access-rejected',
        recipient: regex('[^@\\s]+@[^@\\s]+', 'staff@example.test'),
        locale: regex('uk|en', 'en'),
        links: { primary: link(`${PORTAL}/request-access`) },
        reason: string('Unknown person'),
      },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await fetchNotice(url, 'staff-access-rejected')).toMatchObject({
      locale: 'en',
      reason: 'Unknown person',
    });
  });
});

const fetchContact = (baseUrl: string) =>
  new ContactClient({ baseUrl, token: 'contract-example' }).contact({
    ...{ id: REFERENCE, eventId: CORRELATION, correlationId: CORRELATION, attempts: 0 },
    ...{ kind: 'received', complaintId: REFERENCE, resolutionNo: null },
    ...{ residentId: REFERENCE, createdAt: new Date('2026-12-24T12:00:00Z') },
  });
const contactPath = `/internal/residents/${REFERENCE}/contact`;

test('stage1-emails NOT-08 D-10: the address and language of a resident', async () => {
  pact
    .given('a resident with this ID exists', { id: REFERENCE })
    .uponReceiving('a request for the contact of a resident')
    .withRequest({ method: 'GET', path: contactPath, headers })
    .willRespondWith({
      status: 200,
      headers: json,
      body: {
        email: regex('[^@\\s]+@[^@\\s]+', 'resident@example.test'),
        locale: regex('uk|en', 'en'),
      },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await fetchContact(url)).toEqual({ email: 'resident@example.test', locale: 'en' });
  });
});

test('stage1-emails PRV-07: a deleted resident has no contact', async () => {
  pact
    .given('the resident does not exist', { id: REFERENCE })
    .uponReceiving('a request for the contact of a deleted resident')
    .withRequest({ method: 'GET', path: contactPath, headers })
    .willRespondWith({ status: 410 });
  await pact.executeTest(async ({ url }) => {
    expect(await fetchContact(url)).toBeNull();
  });
});

const CITY = '5d1f3c52-9b7e-4c52-8a52-7f6a0e1b2c11';
const CONTROLLER = '5d1f3c52-9b7e-4c52-8a52-7f6a0e1b2c12';
const person = { cityId: CITY, id: CONTROLLER };
const threshold = {
  ...{ id: REFERENCE, eventId: CORRELATION, correlationId: CORRELATION, attempts: 0 },
  ...{ cityId: CITY, unitId: REFERENCE, staffId: CONTROLLER },
  ...{ active: 4, overdue: 1, thresholdPercent: 20, createdAt: new Date('2026-12-24T12:00:00Z') },
};
const controllers = (baseUrl: string) =>
  new ControllerClient({ baseUrl, token: 'contract-example' });
const controllersPath = `/internal/cities/${CITY}/controllers`;

test('stage2-threshold-email AC-08 NOT-04 D-01: the controllers of a city', async () => {
  pact
    .given('the city has an active controller', person)
    .uponReceiving('a request for the controllers of a city')
    .withRequest({ method: 'GET', path: controllersPath, headers })
    .willRespondWith({
      status: 200,
      headers: json,
      body: { staffIds: eachLike(uuid(CONTROLLER)) },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await controllers(url).recipients(threshold)).toEqual([CONTROLLER]);
  });
});

test('stage2-threshold-email AC-08 NOT-08 D-01: the address and language of a controller', async () => {
  pact
    .given('the city has an active controller', person)
    .uponReceiving('a request for the contact of a controller')
    .withRequest({ method: 'GET', path: `${controllersPath}/${CONTROLLER}/contact`, headers })
    .willRespondWith({
      status: 200,
      headers: json,
      body: {
        email: regex('[^@\\s]+@[^@\\s]+', 'staff@example.test'),
        locale: regex('uk|en', 'en'),
      },
    });
  await pact.executeTest(async ({ url }) => {
    const contact = await controllers(url).contact(threshold);
    expect(contact).toEqual({ email: 'staff@example.test', locale: 'en' });
  });
});

test('stage2-threshold-email AC-08 D-01: nothing for who is no longer a controller of the city', async () => {
  pact
    .given('the person is not a controller of the city', person)
    .uponReceiving('a request for the contact of a former controller')
    .withRequest({ method: 'GET', path: `${controllersPath}/${CONTROLLER}/contact`, headers })
    .willRespondWith({ status: 410 });
  await pact.executeTest(async ({ url }) => {
    expect(await controllers(url).contact(threshold)).toBeNull();
  });
});
