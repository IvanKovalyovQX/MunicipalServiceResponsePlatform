import { fileURLToPath } from 'node:url';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { HttpCatalogDirectory } from '../../src/infrastructure/catalog-directory.ts';

const { boolean, eachLike, string, uuid } = MatchersV3;
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const TOKEN = 'contract-example';
const pact = new PactV3({
  consumer: 'identity-service',
  provider: 'catalog-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
// The provider test replaces the example credential with a real one.
const request = (cityId: string) => ({
  method: 'GET',
  path: `/internal/cities/${cityId}/units`,
  headers: { [SERVICE_TOKEN_HEADER]: string(TOKEN) },
});

test('STF-03 ROLE-03: reads every unit of a city with its state', async () => {
  const unit = {
    id: uuid(),
    districtId: uuid(),
    name: { uk: string('Назва'), en: string('Name') },
    active: boolean(true),
  };
  pact
    .given('the city has a catalog')
    .uponReceiving('a request for all units')
    .withRequest(request(CITY))
    .willRespondWith({
      status: 200,
      headers: { 'Content-Type': 'application/json' },
      body: { items: eachLike(unit) },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await new HttpCatalogDirectory(url, TOKEN).units(CITY)).toMatchObject([
      { name: { uk: 'Назва', en: 'Name' }, active: true },
    ]);
  });
});

test('AC-25: an unknown city has no units', async () => {
  const unknown = '00000000-0000-4000-8000-000000000000';
  pact
    .given('the city does not exist')
    .uponReceiving('a request for all units of an unknown city')
    .withRequest(request(unknown))
    .willRespondWith({ status: 404 });
  await pact.executeTest(async ({ url }) => {
    expect(await new HttpCatalogDirectory(url, TOKEN).units(unknown)).toEqual([]);
  });
});

test('AC-26 DF-09: a catalog that is not ready gives no answer', async () => {
  pact
    .given('the catalog is not ready')
    .uponReceiving('a request for all units before the first synchronisation')
    .withRequest(request(CITY))
    .willRespondWith({ status: 503 });
  await pact.executeTest(async ({ url }) => {
    await expect(new HttpCatalogDirectory(url, TOKEN).units(CITY)).rejects.toMatchObject({
      code: 'UPSTREAM_UNAVAILABLE',
    });
  });
});

test('stage3-new-city-staff AC-04 (contract only) STF-03 D-04: a city that waits to be opened has active units', async () => {
  const waiting = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a04';
  pact
    .given('the city has a map and is not open', { cityId: waiting })
    .uponReceiving('a request for the units of a waiting city')
    .withRequest(request(waiting))
    .willRespondWith({
      ...{ status: 200, headers: { 'Content-Type': 'application/json' } },
      // The state itself is the point here, so it is no example.
      body: {
        items: eachLike({
          ...{ id: uuid(), districtId: uuid(), active: true },
          name: { uk: string('Назва'), en: string('Name') },
        }),
      },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await new HttpCatalogDirectory(url, TOKEN).units(waiting)).toMatchObject([
      { active: true },
    ]);
  });
});
