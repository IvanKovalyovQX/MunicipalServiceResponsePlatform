import 'reflect-metadata';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import type { CityPage, DistrictPage } from '@msrp/contracts';
import { Verifier } from '@pact-foundation/pact';
import { afterAll, beforeAll, test } from 'vitest';
import { createGatewayApp } from '../../src/app.ts';

const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const cities: CityPage = {
  items: [
    {
      id: CITY,
      name: { uk: 'Київ', en: 'Kyiv' },
      timezone: 'Europe/Kyiv',
      bbox: [30.2, 50.2, 30.8, 50.6],
      tilesUrl: 'http://localhost:9000/map-tiles/city.pmtiles',
    },
  ],
  nextCursor: null,
};
const districts: DistrictPage = {
  items: [
    {
      id: 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11',
      cityId: CITY,
      name: { uk: 'Подільський район', en: 'Podilskyi District' },
      bbox: [30.3, 50.4, 30.5, 50.5],
      tilesUrl: 'http://localhost:9000/map-tiles/district.pmtiles',
    },
  ],
  nextCursor: null,
};

let app: Awaited<ReturnType<typeof createGatewayApp>>;
beforeAll(async () => {
  app = await createGatewayApp({
    get: ({ path }) =>
      Promise.resolve({
        status: 200,
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify(path.endsWith('/districts') ? districts : cities),
      }),
  });
  await app.listen(0, '127.0.0.1');
});
afterAll(() => app.close());

test('api-gateway honours the citizen-web contract', { timeout: 30_000 }, async () => {
  const { port } = (app.getHttpServer() as { address(): AddressInfo }).address();
  await new Verifier({
    provider: 'api-gateway',
    providerBaseUrl: `http://127.0.0.1:${port}`,
    pactUrls: [
      fileURLToPath(new URL('../../../../pacts/citizen-web-api-gateway.json', import.meta.url)),
    ],
    stateHandlers: { 'a published city exists': () => Promise.resolve() },
    logLevel: 'warn',
  }).verifyProvider();
});
