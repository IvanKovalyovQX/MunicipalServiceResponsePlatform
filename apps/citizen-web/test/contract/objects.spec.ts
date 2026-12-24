import { fileURLToPath } from 'node:url';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { ApiClient } from '../../src/api.ts';

const { eachLike, integer, like, nullValue, regex, string, uuid } = MatchersV3;
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const HOUSE = '5d1f3f0e-3c7a-4a52-9c1e-2f6b8d7a9e01';
const pact = new PactV3({
  consumer: 'citizen-web',
  provider: 'api-gateway',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
const json = { 'Content-Type': 'application/json' };
const text = { uk: string('вулиця Центральна, 4'), en: string('Tsentralna Street, 4') };
const shared = {
  id: uuid(HOUSE),
  districtId: uuid(),
  districtName: text,
  type: regex('^(BUILDING|STREET_SEGMENT|AREA)$', 'BUILDING'),
  title: text,
  detail: nullValue(),
  bbox: like([30.1, 50.1, 30.2, 50.2]),
};
const object = { ...shared, cityId: uuid(CITY), status: regex('^(ACTIVE|HIDDEN)$', 'ACTIVE') };

test('AC-21: searches objects of a city', async () => {
  pact
    .given('the city has objects')
    .uponReceiving('a search')
    .withRequest({
      method: 'GET',
      path: '/api/v1/objects/search',
      query: { cityId: CITY, q: 'центральна 4' },
    })
    .willRespondWith({
      status: 200,
      headers: json,
      body: {
        items: eachLike({
          ...shared,
          kind: regex('^(OBJECT|STREET)$', 'STREET'),
          type: 'STREET_SEGMENT',
          segmentCount: integer(2),
        }),
        nextCursor: string('next'),
      },
    });
  await pact.executeTest(async ({ url }) => {
    const page = await new ApiClient(url).searchObjects(CITY, 'центральна 4');
    expect(page.items).toHaveLength(1);
  });
});

test('AC-32: learns that the search is unavailable', async () => {
  pact
    .given('the search is unavailable')
    .uponReceiving('a search that fails')
    .withRequest({
      method: 'GET',
      path: '/api/v1/objects/search',
      query: { cityId: CITY, q: 'центральна' },
    })
    .willRespondWith({
      status: 503,
      headers: { 'Content-Type': 'application/problem+json' },
      body: { code: 'SERVICE_UNAVAILABLE' },
    });
  await pact.executeTest(async ({ url }) => {
    await expect(new ApiClient(url).searchObjects(CITY, 'центральна')).rejects.toMatchObject({
      status: 503,
    });
  });
});

test('AC-01: reads an object', async () => {
  pact
    .given('the city has objects')
    .uponReceiving('a request for an object')
    .withRequest({ method: 'GET', path: `/api/v1/objects/${HOUSE}` })
    .willRespondWith({ status: 200, headers: json, body: object });
  await pact.executeTest(async ({ url }) => {
    expect(await new ApiClient(url).getObject(HOUSE)).toMatchObject({ id: HOUSE });
  });
});

test('AC-14: learns that there is no such object', async () => {
  const unknown = '00000000-0000-4000-8000-000000000000';
  pact
    .given('the object does not exist')
    .uponReceiving('a request for an unknown object')
    .withRequest({ method: 'GET', path: `/api/v1/objects/${unknown}` })
    .willRespondWith({
      status: 404,
      headers: { 'Content-Type': 'application/problem+json' },
      body: { code: 'NOT_FOUND' },
    });
  await pact.executeTest(async ({ url }) => {
    await expect(new ApiClient(url).getObject(unknown)).rejects.toMatchObject({ status: 404 });
  });
});

test('AC-29: reads the sections of a street', async () => {
  pact
    .given('the city has objects')
    .uponReceiving('a request for street sections')
    .withRequest({
      method: 'GET',
      path: `/api/v1/objects/${HOUSE}/segments`,
      query: { limit: '200' },
    })
    .willRespondWith({
      status: 200,
      headers: json,
      body: { items: eachLike(object), nextCursor: nullValue() },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await new ApiClient(url).listStreetSegments(HOUSE)).toHaveLength(1);
  });
});

test('AC-35: reads nearby objects', async () => {
  pact
    .given('the city has objects')
    .uponReceiving('a request for nearby objects')
    .withRequest({ method: 'GET', path: `/api/v1/objects/${HOUSE}/nearby` })
    .willRespondWith({ status: 200, headers: json, body: { items: eachLike(object) } });
  await pact.executeTest(async ({ url }) => {
    expect(await new ApiClient(url).listNearby(HOUSE)).toHaveLength(1);
  });
});
