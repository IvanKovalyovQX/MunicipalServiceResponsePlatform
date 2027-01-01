import { fileURLToPath } from 'node:url';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { HttpGeoDirectory } from '../../src/infrastructure/geo-directory.ts';

const { boolean, eachLike, string, uuid } = MatchersV3;
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const OTHER = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a02';
const TOKEN = 'contract-example';
const pact = new PactV3({
  consumer: 'identity-service',
  provider: 'geo-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
const query = { limit: '100' };
const page = (id: string) => ({
  status: 200,
  headers: { 'Content-Type': 'application/json' },
  body: {
    items: eachLike({ id: uuid(id), name: { uk: string('Назва'), en: string('Name') } }),
    nextCursor: null,
  },
});

test('STF-01: finds a published city and its name', async () => {
  pact
    .given('a published city exists')
    .uponReceiving('a request for cities from identity-service')
    .withRequest({ method: 'GET', path: '/api/v1/cities', query })
    .willRespondWith(page(CITY));
  await pact.executeTest(async ({ url }) => {
    const geo = new HttpGeoDirectory(url, TOKEN);
    expect(await geo.city(CITY)).toEqual({ id: CITY, name: { uk: 'Назва', en: 'Name' } });
  });
});

test('STF-01: a city that is not listed is unknown', async () => {
  pact
    .given('a published city exists')
    .uponReceiving('a request for cities while looking for an unknown one')
    .withRequest({ method: 'GET', path: '/api/v1/cities', query })
    .willRespondWith(page(CITY));
  await pact.executeTest(async ({ url }) => {
    const unknown = '00000000-0000-4000-8000-000000000000';
    expect(await new HttpGeoDirectory(url, TOKEN).city(unknown)).toBeNull();
  });
});

test('stage3-disabled-city AC-03 (contract only) ADM-01: the name, the state and the zone of a disabled city', async () => {
  pact
    .given('a disabled city exists')
    .uponReceiving('a request for every city from identity-service')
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
    })
    // stage3-new-city-staff D-04: a closed city is looked up among those that wait.
    .given('a city with a map was never open')
    .uponReceiving('a request for waiting cities, none of them the disabled one')
    .withRequest({
      ...{ method: 'GET', path: '/internal/prepared-cities' },
      headers: { [SERVICE_TOKEN_HEADER]: string(TOKEN) },
    })
    .willRespondWith({
      ...{ status: 200, headers: { 'Content-Type': 'application/json' } },
      body: { items: eachLike({ id: uuid(OTHER), districts: eachLike({ id: uuid() }) }) },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await new HttpGeoDirectory(url, TOKEN).cityForDisplay(CITY)).toEqual({
      ...{ id: CITY, name: { uk: 'Бета', en: 'Beta' } },
      ...{ enabled: false, timezone: 'Europe/Kyiv' },
    });
  });
});

test('stage3-new-city-staff AC-04 (contract only) ADM-01 D-04: the cities that wait to be opened', async () => {
  pact
    .given('a city with a map was never open')
    .uponReceiving('a request for waiting cities from identity-service')
    .withRequest({
      ...{ method: 'GET', path: '/internal/prepared-cities' },
      headers: { [SERVICE_TOKEN_HEADER]: string(TOKEN) },
    })
    .willRespondWith({
      ...{ status: 200, headers: { 'Content-Type': 'application/json' } },
      body: { items: eachLike({ id: uuid(CITY), districts: eachLike({ id: uuid() }) }) },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await new HttpGeoDirectory(url, TOKEN).isWaiting(CITY)).toBe(true);
  });
});
