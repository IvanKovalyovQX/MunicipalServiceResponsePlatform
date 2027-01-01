import { fileURLToPath } from 'node:url';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { HttpCatalog } from '../../src/infrastructure/http-catalog.ts';

const { boolean, eachLike, integer, string, uuid } = MatchersV3;
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const DISTRICT = 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11';
const UNKNOWN = '00000000-0000-4000-8000-000000000000';
/** It has a catalog that nobody but the panel sees. */
const PREPARED = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a04';
/** Of the city in the provider state, by its key. */
const CATEGORY = '1e7f2f3e-52c5-4c0a-9d55-3f5a5b7a1c02';
const TOKEN = 'contract-example';
const pact = new PactV3({
  consumer: 'complaint-service',
  provider: 'catalog-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
const request = (cityId: string) => ({
  method: 'GET',
  path: `/internal/cities/${cityId}/submission-rules`,
  query: { categoryId: CATEGORY, districtId: DISTRICT },
  // The provider test replaces the example credential with a real one.
  headers: { [SERVICE_TOKEN_HEADER]: string(TOKEN) },
});
const rules = (url: string, cityId: string) =>
  new HttpCatalog(url, TOKEN).rules({ cityId, categoryId: CATEGORY, districtId: DISTRICT }, 5_000);

test('CMP-02 LIF-02 ADM-08: reads the category, the unit and the settings together', async () => {
  const name = { uk: string('Назва'), en: string('Name') };
  pact
    .given('the city has a catalog and a category', { id: CATEGORY })
    .uponReceiving('a request for submission rules')
    .withRequest(request(CITY))
    .willRespondWith({
      ...{ status: 200, headers: { 'Content-Type': 'application/json' } },
      body: {
        category: { id: string(CATEGORY), name, enabled: boolean(true) },
        district: { id: string(DISTRICT), name },
        unitId: uuid(),
        ...{ resolutionHours: integer(336), maxPhotos: integer(5), maxVideos: integer(1) },
        complaintsPerDay: integer(10),
        rejectionReasons: eachLike({ code: string('DUPLICATE'), name }),
      },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await rules(url, CITY)).toMatchObject({
      ...{ category: { id: CATEGORY, enabled: true }, district: { id: DISTRICT } },
      ...{ resolutionHours: 336, complaintsPerDay: 10 },
    });
  });
});

test.each([
  ['the city does not exist', UNKNOWN, 404],
  ['the catalog is not ready', CITY, 503],
])('CMP-09: %s: nothing can be submitted now', async (state, cityId, status) => {
  pact
    .given(state)
    .uponReceiving(`a request for submission rules when ${state}`)
    .withRequest(request(cityId))
    .willRespondWith({ status });
  await pact.executeTest(async ({ url }) => {
    await expect(rules(url, cityId)).rejects.toThrow('catalog');
  });
});

test('PRT-03 DF-05: reads every unit of a city, with its name', async () => {
  const name = { uk: string('Назва'), en: string('Name') };
  const unit = { id: uuid(), districtId: uuid(DISTRICT), name, active: boolean(true) };
  pact
    .given('the city has a catalog')
    .uponReceiving('a request for all units')
    .withRequest({ ...request(CITY), path: `/internal/cities/${CITY}/units`, query: {} })
    .willRespondWith({
      ...{ status: 200, headers: { 'Content-Type': 'application/json' } },
      body: { items: eachLike(unit) },
    });
  await pact.executeTest(async ({ url }) => {
    const units = await new HttpCatalog(url, TOKEN).units(CITY, 5_000);
    expect(units).toMatchObject([{ active: true, name: { en: 'Name' } }]);
  });
});

test('stage3-disabled-city AC-05 (contract only) STF-03: reads by what staff filter the complaints of a city', async () => {
  const name = { uk: string('Назва'), en: string('Name') };
  pact
    .given('the city has a catalog')
    .uponReceiving('a request for the filters of a city')
    .withRequest({ ...request(CITY), path: `/internal/cities/${CITY}/filters`, query: {} })
    .willRespondWith({
      ...{ status: 200, headers: { 'Content-Type': 'application/json' } },
      body: {
        categories: eachLike({ id: uuid(CATEGORY), name, enabled: boolean(true) }),
        districts: eachLike({ id: uuid(DISTRICT), name }),
      },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await new HttpCatalog(url, TOKEN).filters(CITY, 5_000)).toEqual({
      categories: [{ id: CATEGORY, name: { uk: 'Назва', en: 'Name' }, enabled: true }],
      districts: [{ id: DISTRICT, name: { uk: 'Назва', en: 'Name' } }],
    });
  });
});

test('stage3-disabled-city AC-05 (contract only): a city that the catalog does not know has no filters', async () => {
  pact
    .given('the city does not exist')
    .uponReceiving('a request for the filters of an unknown city')
    .withRequest({ ...request(UNKNOWN), path: `/internal/cities/${UNKNOWN}/filters`, query: {} })
    .willRespondWith({ status: 404 });
  await pact.executeTest(async ({ url }) => {
    expect(await new HttpCatalog(url, TOKEN).filters(UNKNOWN, 5_000)).toBeNull();
  });
});

test('stage3-new-city-catalog AC-04 AC-05 (contract only) ADM-01 D-03 D-05: nothing is known of a city that is not open yet', async () => {
  const headers = { [SERVICE_TOKEN_HEADER]: string(TOKEN) };
  const ask = (what: string, sent: object) =>
    pact
      .given('the city has a map and is not open', { cityId: PREPARED })
      .uponReceiving(`a request for ${what} of a city that is not open`)
      .withRequest({ ...request(PREPARED), ...sent })
      .willRespondWith({ status: 404 });
  ask('submission rules', {});
  for (const list of ['filters', 'units']) {
    ask(list, { path: `/internal/cities/${PREPARED}/${list}`, query: {}, headers });
  }
  await pact.executeTest(async ({ url }) => {
    await expect(rules(url, PREPARED)).rejects.toThrow('catalog');
    const catalog = new HttpCatalog(url, TOKEN);
    expect(await catalog.filters(PREPARED, 5_000)).toBeNull();
    expect(await catalog.units(PREPARED, 5_000)).toBeNull();
  });
});
