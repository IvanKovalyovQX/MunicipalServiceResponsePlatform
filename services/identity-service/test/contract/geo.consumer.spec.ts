import { fileURLToPath } from 'node:url';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { HttpGeoDirectory } from '../../src/infrastructure/geo-directory.ts';

const { eachLike, string, uuid } = MatchersV3;
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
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
    const geo = new HttpGeoDirectory(url);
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
    expect(await new HttpGeoDirectory(url).city(unknown)).toBeNull();
  });
});
