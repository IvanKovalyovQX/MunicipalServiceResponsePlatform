import { fileURLToPath } from 'node:url';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { HttpCities } from '../../src/infrastructure/http-cities.ts';

const { eachLike, string, uuid } = MatchersV3;
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const pact = new PactV3({
  consumer: 'analytics-service',
  provider: 'geo-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});

test('stage2-city-statistics AC-05 (contract only): the time zones of the published cities', async () => {
  pact
    .given('a published city exists')
    .uponReceiving('a request for cities from analytics-service')
    .withRequest({ method: 'GET', path: '/api/v1/cities', query: { limit: '100' } })
    .willRespondWith({
      ...{ status: 200, headers: { 'Content-Type': 'application/json' } },
      body: {
        items: eachLike({ id: uuid(CITY), timezone: string('Europe/Kyiv') }),
        nextCursor: null,
      },
    });
  await pact.executeTest(async ({ url }) => {
    const zones = await new HttpCities(url).timeZones();
    expect([...zones]).toEqual([[CITY, 'Europe/Kyiv']]);
  });
});
