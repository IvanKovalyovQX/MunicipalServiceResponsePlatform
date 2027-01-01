import { fileURLToPath } from 'node:url';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { ApiClient } from '../../src/api.ts';

const { decimal, eachLike, regex, string, uuid } = MatchersV3;
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const pact = new PactV3({
  consumer: 'citizen-web',
  provider: 'api-gateway',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
const headers = { 'Content-Type': 'application/json' };
const mapFields = {
  name: { uk: string('Назва'), en: string('Name') },
  bbox: [decimal(30.2), decimal(50.2), decimal(30.8), decimal(50.6)],
  tilesUrl: regex('^https?://.+\\.pmtiles$', 'http://localhost:9000/map-tiles/a.pmtiles'),
};

test('stage3-city-language AC-06 (the shape only) ADM-01: lists cities', async () => {
  pact
    .given('a published city exists')
    .uponReceiving('a request for cities')
    .withRequest({ method: 'GET', path: '/api/v1/cities' })
    .willRespondWith({
      status: 200,
      headers,
      body: {
        items: eachLike({
          ...{ id: uuid(CITY), ...mapFields },
          defaultLanguage: regex('^(uk|en)$', 'en'),
        }),
        nextCursor: null,
      },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await new ApiClient(url).listCities()).toMatchObject([
      { id: CITY, defaultLanguage: 'en' },
    ]);
  });
});

test('lists districts', async () => {
  pact
    .given('a published city exists')
    .uponReceiving('a request for districts')
    .withRequest({ method: 'GET', path: `/api/v1/cities/${CITY}/districts` })
    .willRespondWith({
      status: 200,
      headers,
      body: {
        items: eachLike({ id: uuid(), cityId: uuid(CITY), ...mapFields }),
        nextCursor: null,
      },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await new ApiClient(url).listDistricts(CITY)).toMatchObject([{ cityId: CITY }]);
  });
});
