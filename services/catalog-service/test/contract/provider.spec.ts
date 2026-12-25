import { fileURLToPath } from 'node:url';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { Verifier } from '@pact-foundation/pact';
import { afterAll, beforeAll, test } from 'vitest';
import { Harness, NOW, TOKENS, type Instance } from '../integration/harness.ts';

const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
let h: Harness;
let service: Instance;

beforeAll(async () => {
  h = await Harness.create();
  const name = { uk: 'Подільський район', en: 'Podilskyi District' };
  const districts = [{ id: 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11', name }];
  h.geo.cities = [{ id: CITY, districts }];
  service = await h.instance();
  await h.sync(service);
});
afterAll(() => h.close());

const wasRead = (at: Date | null) => async () => {
  await h.sql.query('UPDATE city SET synced_at = $1', [at]);
};

test.each([
  ['api-gateway', TOKENS.gateway],
  ['identity-service', TOKENS.identity],
  ['media-service', TOKENS.media],
])('catalog-service honours the %s contract', { timeout: 60_000 }, async (consumer, token) => {
  const file = `../../../../pacts/${consumer}-catalog-service.json`;
  await new Verifier({
    provider: 'catalog-service',
    providerBaseUrl: service.url,
    pactUrls: [fileURLToPath(new URL(file, import.meta.url))],
    // The contract holds an example credential: the real one is set here.
    requestFilter: (req, _res, next) => {
      req.headers[SERVICE_TOKEN_HEADER] = token;
      next();
    },
    stateHandlers: {
      'the city has a catalog': wasRead(NOW),
      'the city does not exist': wasRead(NOW),
      'the catalog is not ready': wasRead(null),
    },
    logLevel: 'warn',
  }).verifyProvider();
});
