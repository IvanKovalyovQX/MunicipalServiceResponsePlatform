import { fileURLToPath } from 'node:url';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { HttpPublishedCities } from '../../src/infrastructure/http-published-cities.ts';

const { eachLike, like, string, uuid } = MatchersV3;
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const DISTRICT = 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11';
const TOKEN = 'contract';
const pact = new PactV3({
  consumer: 'catalog-service',
  provider: 'geo-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
const query = { limit: '100' };
const page = (item: object) => ({
  status: 200,
  headers: { 'Content-Type': 'application/json' },
  // A page without the field would be refused: only `null` means that it is the last one.
  body: { items: eachLike(item), nextCursor: null },
});

test('D-02 ADM-06: reads the published cities', async () => {
  pact
    .given('a published city exists')
    .uponReceiving('a request for cities from catalog-service')
    .withRequest({ method: 'GET', path: '/api/v1/cities', query })
    .willRespondWith(page({ id: uuid(CITY) }));
  await pact.executeTest(async ({ url }) => {
    expect(await new HttpPublishedCities(url, TOKEN).cityIds()).toEqual([CITY]);
  });
});

test('D-02 ADM-04: reads the districts of a city', async () => {
  const name = { uk: string('Назва'), en: string('Name') };
  pact
    .given('a published city exists')
    .uponReceiving('a request for districts from catalog-service')
    .withRequest({ method: 'GET', path: `/api/v1/cities/${CITY}/districts`, query })
    .willRespondWith(page({ id: uuid(DISTRICT), name }));
  await pact.executeTest(async ({ url }) => {
    expect(await new HttpPublishedCities(url, TOKEN).districts(CITY)).toEqual([
      { id: DISTRICT, name: { uk: 'Назва', en: 'Name' } },
    ]);
  });
});

test('DF-04: a city that disappears between two requests is not an empty one', async () => {
  const unknown = '00000000-0000-4000-8000-000000000000';
  pact
    .given('the city does not exist')
    .uponReceiving('a request for districts of an unknown city from catalog-service')
    .withRequest({ method: 'GET', path: `/api/v1/cities/${unknown}/districts`, query })
    .willRespondWith({ status: 404 });
  await pact.executeTest(async ({ url }) => {
    await expect(new HttpPublishedCities(url, TOKEN).districts(unknown)).rejects.toThrow(
      'NOT_FOUND',
    );
  });
});

test('stage3-new-city-catalog AC-09 AC-01 (agreement only) ADM-01 D-01: reads the cities that wait to be opened, with their districts', async () => {
  const name = { uk: string('Назва'), en: string('Name') };
  pact
    .given('a city with a map was never open')
    .uponReceiving('a request for prepared cities from catalog-service')
    .withRequest({
      ...{ method: 'GET', path: '/internal/prepared-cities' },
      headers: { 'x-msrp-service-token': like(TOKEN) },
    })
    .willRespondWith({
      ...{ status: 200, headers: { 'Content-Type': 'application/json' } },
      body: {
        items: eachLike({ id: uuid(CITY), districts: eachLike({ id: uuid(DISTRICT), name }) }),
      },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await new HttpPublishedCities(url, TOKEN).preparedCities()).toEqual([
      { id: CITY, districts: [{ id: DISTRICT, name: { uk: 'Назва', en: 'Name' } }] },
    ]);
  });
});
