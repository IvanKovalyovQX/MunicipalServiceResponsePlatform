import 'reflect-metadata';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import type { CityPage, DistrictPage } from '@msrp/contracts';
import { Verifier } from '@pact-foundation/pact';
import { afterAll, beforeAll, test } from 'vitest';
import { createGatewayApp } from '../../src/app.ts';
import { createIdentityStub } from './identity-stub.ts';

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

const identity = createIdentityStub();
const STATES = [
  '2FA setup is open',
  'Google sign-in is enabled',
  'a confirmation link has been used',
  'a confirmation link is valid',
  'a published city exists',
  'a recovery link is valid',
  'a staff password link is valid',
  'an approver is signed in and a request is pending',
  'an approver is signed in and staff exist',
  'an approver is signed in and the request is decided',
  'any address',
  'nobody is signed in',
  'sign-in attempts are used up',
  'the address is not registered',
  'the first 2FA code was accepted',
  'the password is common',
  'the password is wrong',
  'the resident exists',
  'the resident is signed in',
  'the resident signed in long ago',
  'the second step has expired',
  'the second step is open',
  'the staff member has 2FA',
  'the staff member has no 2FA',
  'the staff member is signed in',
];
const stateHandlers = Object.fromEntries(STATES.map((name) => [name, identity.setState(name)]));

let app: Awaited<ReturnType<typeof createGatewayApp>>;
beforeAll(async () => {
  app = await createGatewayApp(
    {
      get: ({ path }) =>
        Promise.resolve({
          status: 200,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify(path.endsWith('/districts') ? districts : cities),
        }),
    },
    identity.options,
  );
  await app.listen(0, '127.0.0.1');
});
afterAll(() => app.close());

test.each(['citizen-web', 'service-portal'])(
  'api-gateway honours the %s contract',
  { timeout: 60_000 },
  async (consumer) => {
    const { port } = (app.getHttpServer() as { address(): AddressInfo }).address();
    const file = `../../../../pacts/${consumer}-api-gateway.json`;
    await new Verifier({
      provider: 'api-gateway',
      providerBaseUrl: `http://127.0.0.1:${port}`,
      pactUrls: [fileURLToPath(new URL(file, import.meta.url))],
      stateHandlers,
      logLevel: 'warn',
    }).verifyProvider();
  },
);
