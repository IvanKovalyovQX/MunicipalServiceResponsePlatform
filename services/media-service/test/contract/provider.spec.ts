import { fileURLToPath } from 'node:url';
import { ASSERTION_HEADER, SERVICE_TOKEN_HEADER, signAssertion } from '@msrp/service-kit';
import { Verifier } from '@pact-foundation/pact';
import { afterAll, beforeAll, test } from 'vitest';
import { LIMITS } from '../integration/catalog-stand-in.ts';
import {
  executor,
  Harness,
  keys,
  resident,
  TOKENS,
  type Instance,
} from '../integration/harness.ts';

/** Fixed values in `api-gateway/test/contract/media.consumer.spec.ts`. */
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const FILE = '4b1f2a10-6d3f-4e0a-8a43-0f7c2e1d9b11';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  h.catalog.cities.set(CITY, LIMITS);
  service = await h.instance();
});
afterAll(() => h.close());

const people = { resident: resident(), staff: executor(CITY) };
const ready = (side: keyof typeof people) => async () => {
  await h.rows('DELETE FROM media');
  const id = await h.seed(people[side]);
  await h.rows('UPDATE media SET id = $2 WHERE id = $1', [id, FILE]);
};

test('media-service honours the api-gateway contract', { timeout: 60_000 }, async () => {
  const file = '../../../../pacts/api-gateway-media-service.json';
  await new Verifier({
    provider: 'media-service',
    providerBaseUrl: service.url,
    pactUrls: [fileURLToPath(new URL(file, import.meta.url))],
    // The contract holds examples: a real credential and identity are made for each request.
    requestFilter: (req, _res, next) => {
      const side = req.path.includes('/staff/') ? 'staff' : 'resident';
      req.headers[SERVICE_TOKEN_HEADER] = TOKENS.gateway;
      const key = keys.privateKey;
      req.headers[ASSERTION_HEADER] = signAssertion(people[side], 'media-service', key, h.clock);
      next();
    },
    stateHandlers: {
      'the city accepts files': () => Promise.resolve(),
      'a ready file of the resident exists': ready('resident'),
      'a ready file of the staff exists': ready('staff'),
    },
    logLevel: 'warn',
  }).verifyProvider();
});
