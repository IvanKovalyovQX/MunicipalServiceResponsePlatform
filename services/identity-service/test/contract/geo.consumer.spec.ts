import { fileURLToPath } from 'node:url';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { HttpGeoDirectory } from '../../src/infrastructure/geo-directory.ts';

const { eachLike, string, uuid } = MatchersV3;
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const DISTRICT = 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11';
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

test('STF-01: units come from the districts of a published city', async () => {
  pact
    .given('a published city exists')
    .uponReceiving('a request for districts from identity-service')
    .withRequest({ method: 'GET', path: `/api/v1/cities/${CITY}/districts`, query })
    .willRespondWith(page(DISTRICT));
  pact
    .given('a published city exists')
    .uponReceiving('a request for cities from identity-service')
    .withRequest({ method: 'GET', path: '/api/v1/cities', query })
    .willRespondWith(page(CITY));
  await pact.executeTest(async ({ url }) => {
    const found = await new HttpGeoDirectory(url).cityUnits(CITY);
    expect(found?.city.id).toBe(CITY);
    expect(found?.units).toHaveLength(5);
  });
});

test('STF-01: an unknown city has no units', async () => {
  const unknown = '00000000-0000-4000-8000-000000000000';
  pact
    .given('the city does not exist')
    .uponReceiving('a request for districts of an unknown city from identity-service')
    .withRequest({ method: 'GET', path: `/api/v1/cities/${unknown}/districts`, query })
    .willRespondWith({ status: 404 });
  pact
    .given('a published city exists')
    .uponReceiving('a request for cities while looking for an unknown one')
    .withRequest({ method: 'GET', path: '/api/v1/cities', query })
    .willRespondWith(page(CITY));
  await pact.executeTest(async ({ url }) => {
    expect(await new HttpGeoDirectory(url).cityUnits(unknown)).toBeNull();
  });
});
