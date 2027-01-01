import { fileURLToPath } from 'node:url';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { HttpGeo } from '../../src/infrastructure/http-geo.ts';

const { boolean, eachLike, regex, string, uuid } = MatchersV3;
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const OBJECT = '5d1f3f0e-3c7a-4a52-9c1e-2f6b8d7a9e01';
const DISTRICT = 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11';
const UNKNOWN = '00000000-0000-4000-8000-000000000000';
const json = { 'Content-Type': 'application/json' };
const TOKEN = 'contract-example';
const LIMIT_MS = 5_000;
const pact = new PactV3({
  consumer: 'complaint-service',
  provider: 'geo-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});

test('CMP-02 DF-21: reads what a complaint keeps of its object', async () => {
  const text = { uk: string('Назва'), en: string('Name') };
  pact
    .given('the city has objects')
    .uponReceiving('a request for an object from complaint-service')
    .withRequest({ method: 'GET', path: `/api/v1/objects/${OBJECT}` })
    .willRespondWith({
      ...{ status: 200, headers: json },
      body: {
        ...{ id: string(OBJECT), cityId: uuid(CITY), districtId: uuid(DISTRICT) },
        ...{ districtName: text, title: text },
        type: regex('BUILDING|STREET_SEGMENT|PLACE', 'BUILDING'),
        status: regex('ACTIVE|HIDDEN', 'ACTIVE'),
      },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await new HttpGeo(url, TOKEN).object(OBJECT, LIMIT_MS)).toMatchObject({
      ...{ id: OBJECT, cityId: CITY, districtId: DISTRICT, status: 'ACTIVE' },
    });
  });
});

test('CMP-02: an object that geo-service does not show is unknown', async () => {
  pact
    .given('the object does not exist')
    .uponReceiving('a request for an unknown object from complaint-service')
    .withRequest({ method: 'GET', path: `/api/v1/objects/${UNKNOWN}` })
    .willRespondWith({ status: 404 });
  await pact.executeTest(async ({ url }) => {
    expect(await new HttpGeo(url, TOKEN).object(UNKNOWN, LIMIT_MS)).toBeNull();
  });
});

test('CMP-10 OI-02: reads the published cities with their time zones', async () => {
  pact
    .given('a published city exists')
    .uponReceiving('a request for cities from complaint-service')
    .withRequest({ method: 'GET', path: '/api/v1/cities', query: { limit: '100' } })
    .willRespondWith({
      ...{ status: 200, headers: json },
      body: {
        items: eachLike({ id: uuid(CITY), timezone: string('Europe/Kyiv') }),
        nextCursor: null,
      },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await new HttpGeo(url, TOKEN).publishedCities(LIMIT_MS)).toEqual([
      { id: CITY, timezone: 'Europe/Kyiv' },
    ]);
  });
});

test('stage3-disabled-city AC-06 (contract only) ADM-01: reads every city with its state and time zone', async () => {
  pact
    .given('a disabled city exists')
    .uponReceiving('a request for every city from complaint-service')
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
    expect(await new HttpGeo(url, TOKEN).allCities(LIMIT_MS)).toMatchObject([
      { id: CITY, timezone: 'Europe/Kyiv', enabled: false, published: false },
    ]);
  });
});
