import { fileURLToPath } from 'node:url';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { HttpCatalog } from '../../src/infrastructure/http-catalog.ts';

const { boolean, string, uuid } = MatchersV3;
/** Not the city of the other contracts, which has a catalog of its own. */
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a02';
const UNKNOWN = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a03';
/** It has a catalog that nobody but the panel sees. */
const PREPARED = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a04';
const HIDDEN = 'd0000000-0000-4000-8000-0000000000f1';
const DELETED = 'd0000000-0000-4000-8000-0000000000f2';
const UNIT = 'd0000000-0000-4000-8000-0000000000f3';
const pact = new PactV3({
  consumer: 'analytics-service',
  provider: 'catalog-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
const ask = (state: string, name: string, cityId: string) =>
  pact
    .given(state, { cityId, hidden: HIDDEN, deleted: DELETED, unit: UNIT })
    .uponReceiving(name)
    .withRequest({
      ...{ method: 'GET', path: `/internal/cities/${cityId}/structure` },
      // The provider test replaces the example credential with a real one.
      headers: { [SERVICE_TOKEN_HEADER]: string('contract-example') },
    });

test('stage2-statistics-breakdown AC-06 AC-07, stage2-overdue-alert AC-06 (contract only): the structure of a city', async () => {
  const name = { uk: string('Назва'), en: string('Name') };
  ask(
    'only a hidden district and a deleted department',
    'a request for the structure of a city',
    CITY,
  )
    // Exactly these: nothing of the other city.
    .willRespondWith({
      ...{ status: 200, headers: { 'Content-Type': 'application/json' } },
      body: {
        districts: [{ id: HIDDEN, name, active: false }],
        departments: [{ id: DELETED, name, active: boolean(false) }],
        // The value itself: the unit has another one than a new unit gets.
        units: [
          {
            id: uuid(UNIT),
            departmentId: DELETED,
            districtId: HIDDEN,
            overdueThresholdPercent: 35,
          },
        ],
      },
    });
  await pact.executeTest(async ({ url }) => {
    expect(await new HttpCatalog(url, 'contract-example').structureOf(CITY)).toEqual({
      districts: [{ id: HIDDEN, name: { uk: 'Назва', en: 'Name' }, active: false }],
      departments: [{ id: DELETED, name: { uk: 'Назва', en: 'Name' }, active: false }],
      units: [{ id: UNIT, departmentId: DELETED, districtId: HIDDEN, overdueThresholdPercent: 35 }],
    });
  });
});

test('stage2-statistics-breakdown AC-07 (contract only): an unknown city', async () => {
  ask(
    'the city does not exist',
    'a request for the structure of an unknown city',
    UNKNOWN,
  ).willRespondWith({
    status: 404,
  });
  await pact.executeTest(async ({ url }) => {
    await expect(new HttpCatalog(url, 'contract-example').structureOf(UNKNOWN)).rejects.toThrow(
      'CATALOG_404',
    );
  });
});

test('stage3-new-city-catalog AC-04 (contract only) ADM-01 D-03: a city that is not open yet has no structure', async () => {
  const name = 'a request for the structure of a city that is not open';
  ask('the city has a map and is not open', name, PREPARED).willRespondWith({ status: 404 });
  await pact.executeTest(async ({ url }) => {
    const catalog = new HttpCatalog(url, 'contract-example');
    await expect(catalog.structureOf(PREPARED)).rejects.toThrow('CATALOG_404');
  });
});
