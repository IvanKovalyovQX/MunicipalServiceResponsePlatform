import { fileURLToPath } from 'node:url';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { HttpCityLimits } from '../../src/infrastructure/http-city-limits.ts';

const { boolean, integer, string } = MatchersV3;
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const UNKNOWN = '00000000-0000-4000-8000-000000000000';
/** It has a catalog that nobody but the panel sees. */
const PREPARED = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a04';
const TOKEN = 'contract-example';
const pact = new PactV3({
  consumer: 'media-service',
  provider: 'catalog-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
const request = (cityId: string) => ({
  method: 'GET',
  path: `/internal/cities/${cityId}/file-limits`,
  // The provider test replaces the example credential with a real one.
  headers: { [SERVICE_TOKEN_HEADER]: string(TOKEN) },
});

test('CMP-03 ADM-08: reads the file limits of a city', async () => {
  const limits = {
    ...{ published: true, maxPhotos: 5, maxPhotoBytes: 10_485_760 },
    ...{ maxVideos: 1, maxVideoBytes: 104_857_600 },
  };
  pact
    .given('the city has a catalog')
    .uponReceiving('a request for file limits')
    .withRequest(request(CITY))
    .willRespondWith({
      status: 200,
      headers: { 'Content-Type': 'application/json' },
      body: {
        published: boolean(true),
        maxPhotos: integer(limits.maxPhotos),
        maxPhotoBytes: integer(limits.maxPhotoBytes),
        maxVideos: integer(limits.maxVideos),
        maxVideoBytes: integer(limits.maxVideoBytes),
      },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await new HttpCityLimits(url, TOKEN).of(CITY)).toEqual(limits);
  });
});

test('OI-04: an unknown city has no limits', async () => {
  pact
    .given('the city does not exist')
    .uponReceiving('a request for file limits of an unknown city')
    .withRequest(request(UNKNOWN))
    .willRespondWith({ status: 404 });
  await pact.executeTest(async ({ url }) => {
    expect(await new HttpCityLimits(url, TOKEN).of(UNKNOWN)).toBeNull();
  });
});

test('DF-13: a catalog that is not ready is an outage, not an unknown city', async () => {
  pact
    .given('the catalog is not ready')
    .uponReceiving('a request for file limits before the first reading')
    .withRequest(request(CITY))
    .willRespondWith({ status: 503 });
  await pact.executeTest(async ({ url }) => {
    await expect(new HttpCityLimits(url, TOKEN).of(CITY)).rejects.toThrow('catalog');
  });
});

test('stage3-new-city-catalog AC-04 (contract only) ADM-01 D-03: a city that is not open yet has no limits', async () => {
  pact
    .given('the city has a map and is not open', { cityId: PREPARED })
    .uponReceiving('a request for file limits of a city that is not open')
    .withRequest(request(PREPARED))
    .willRespondWith({ status: 404 });
  await pact.executeTest(async ({ url }) => {
    expect(await new HttpCityLimits(url, TOKEN).of(PREPARED)).toBeNull();
  });
});
