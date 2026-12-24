import 'reflect-metadata';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Verifier } from '@pact-foundation/pact';
import { afterAll, beforeAll, test } from 'vitest';
import type { MapCatalog } from '../../src/application/map-catalog.ts';
import { createGeoApp } from '../../src/app.ts';

const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const RELEASE = '0b9d2a0e-6f0e-4b3a-8f0e-0d3c1b2a4f55';
const catalog: MapCatalog = {
  listCities: () =>
    Promise.resolve({
      items: [
        {
          id: CITY,
          name: { uk: 'Київ', en: 'Kyiv' },
          timezone: 'Europe/Kyiv',
          bbox: [30.2, 50.2, 30.8, 50.6],
          releaseId: RELEASE,
        },
      ],
      nextAfterId: null,
    }),
  listDistricts: (cityId) =>
    Promise.resolve(
      cityId === CITY
        ? {
            items: [
              {
                id: 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11',
                cityId,
                name: { uk: 'Подільський район', en: 'Podilskyi District' },
                bbox: [30.3, 50.4, 30.5, 50.5],
                releaseId: RELEASE,
              },
            ],
            nextAfterId: null,
          }
        : null,
    ),
  ping: () => Promise.resolve(),
};

let app: Awaited<ReturnType<typeof createGeoApp>>;
beforeAll(async () => {
  app = await createGeoApp({ catalog, tilesPublicUrl: 'http://localhost:9000/map-tiles' });
  await app.listen(0, '127.0.0.1');
});
afterAll(() => app.close());

test('geo-service honours the contracts of its consumers', { timeout: 30_000 }, async () => {
  const { port } = (app.getHttpServer() as { address(): AddressInfo }).address();
  await new Verifier({
    provider: 'geo-service',
    providerBaseUrl: `http://127.0.0.1:${port}`,
    pactUrls: ['api-gateway', 'identity-service'].map((consumer) =>
      fileURLToPath(new URL(`../../../../pacts/${consumer}-geo-service.json`, import.meta.url)),
    ),
    stateHandlers: {
      'a published city exists': () => Promise.resolve(),
      'the city does not exist': () => Promise.resolve(),
    },
    logLevel: 'warn',
  }).verifyProvider();
});
