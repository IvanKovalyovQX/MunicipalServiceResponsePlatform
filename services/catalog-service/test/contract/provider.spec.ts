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

/** The agreed ID for a category with a unit. No other table but the routes refers to it. */
async function withCategoryId(id: string): Promise<void> {
  const client = await h.sql.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<Record<string, unknown>>(
      `DELETE FROM routing_rule WHERE category_id =
         (SELECT id FROM category WHERE city_id = $1 AND code = 'road') RETURNING *`,
      [CITY],
    );
    await client.query(`UPDATE category SET id = $2 WHERE city_id = $1 AND code = 'road'`, [
      CITY,
      id,
    ]);
    for (const row of rows) {
      await client.query(
        'INSERT INTO routing_rule SELECT * FROM jsonb_populate_record(NULL::routing_rule, $1)',
        [{ ...row, category_id: id }],
      );
    }
    await client.query('COMMIT');
  } finally {
    client.release();
  }
}

test.each([
  ['api-gateway', TOKENS.gateway],
  ['identity-service', TOKENS.identity],
  ['media-service', TOKENS.media],
  ['complaint-service', TOKENS.complaint],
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
      'the city has a catalog and a category': async (parameters) => {
        await wasRead(NOW)();
        await withCategoryId((parameters as { id: string }).id);
      },
      'the city does not exist': wasRead(NOW),
      'the catalog is not ready': wasRead(null),
    },
    logLevel: 'warn',
  }).verifyProvider();
});
