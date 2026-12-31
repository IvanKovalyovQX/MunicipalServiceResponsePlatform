import { fileURLToPath } from 'node:url';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { UnitClient } from '../../src/infrastructure/threshold-clients.ts';

const { boolean, regex, string, uuid } = MatchersV3;
/** A city of the provider test, with a whole catalog. */
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const ID = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
const pact = new PactV3({
  consumer: 'notification-service',
  provider: 'catalog-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});

test('stage2-threshold-email AC-08 NOT-08 D-02: the names of a unit in both languages', async () => {
  pact
    .given('the city has a catalog')
    .uponReceiving('a request for the units of a city for an email')
    .withRequest({
      method: 'GET',
      path: `/internal/cities/${CITY}/units`,
      headers: {
        // The provider test replaces the example credential with its own.
        'x-msrp-service-token': string('contract-example'),
        'x-correlation-id': regex('[0-9a-f-]{36}', ID),
      },
    })
    .willRespondWith({
      status: 200,
      headers: { 'Content-Type': regex('application/json.*', 'application/json') },
      body: {
        items: MatchersV3.eachLike({
          ...{ id: uuid(ID), districtId: uuid(ID), active: boolean(true) },
          name: { uk: string('Дороги, Північний'), en: string('Roads, North') },
        }),
      },
    });
  await pact.executeTest(async ({ url }) => {
    const client = new UnitClient({ baseUrl: url, token: 'contract-example' });
    const name = await client.name({
      ...{ eventId: ID, correlationId: ID, cityId: CITY, unitId: ID, attempts: 0 },
      ...{ active: 4, overdue: 1, thresholdPercent: 20 },
      createdAt: new Date('2026-12-24T12:00:00Z'),
    });
    expect(name).toEqual({ uk: 'Дороги, Північний', en: 'Roads, North' });
  });
});
