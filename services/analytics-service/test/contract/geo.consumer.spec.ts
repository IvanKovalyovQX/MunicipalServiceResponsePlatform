import { fileURLToPath } from 'node:url';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { HttpCities } from '../../src/infrastructure/http-cities.ts';

const { boolean, eachLike, string, uuid } = MatchersV3;
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const TOKEN = 'contract-example';
const pact = new PactV3({
  consumer: 'analytics-service',
  provider: 'geo-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});

test('stage2-city-statistics AC-05 stage3-disabled-city AC-01 (contract only): the time zones of all cities', async () => {
  pact
    .given('a disabled city exists')
    .uponReceiving('a request for every city from analytics-service')
    .withRequest({
      ...{ method: 'GET', path: '/internal/cities' },
      // The provider test replaces the example credential with a real one.
      headers: { [SERVICE_TOKEN_HEADER]: string(TOKEN) },
    })
    .willRespondWith({
      ...{ status: 200, headers: { 'Content-Type': 'application/json' } },
      body: {
        items: eachLike({
          id: uuid(CITY),
          name: { uk: string('Бета'), en: string('Beta') },
          timezone: string('Europe/Kyiv'),
          enabled: boolean(false),
          published: boolean(false),
        }),
      },
    });
  await pact.executeTest(async ({ url }) => {
    const zones = await new HttpCities(url, TOKEN).timeZones();
    expect([...zones]).toEqual([[CITY, 'Europe/Kyiv']]);
  });
});
