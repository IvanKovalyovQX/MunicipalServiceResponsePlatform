import { fileURLToPath } from 'node:url';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { HttpUpstream } from '../../src/upstream.ts';

const { boolean, eachLike, integer, string, uuid } = MatchersV3;
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const UNKNOWN = '00000000-0000-4000-8000-000000000000';
const TOKEN = 'contract-example';
const correlationId = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
const pact = new PactV3({
  consumer: 'api-gateway',
  provider: 'catalog-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
const json = { 'Content-Type': 'application/json' };
const problem = { 'Content-Type': 'application/problem+json' };
const text = { uk: string('Назва'), en: string('Name') };
// The provider test replaces the example credential with a real one.
const headers = { [SERVICE_TOKEN_HEADER]: string(TOKEN) };

const unit = { id: uuid(), districtId: uuid(), name: text };
const category = { id: uuid(), name: text, examples: text, enabled: boolean(true) };
const limits = {
  ...{ maxPhotos: integer(5), maxPhotoBytes: integer(10_485_760), maxVideos: integer(1) },
  ...{ maxVideoBytes: integer(104_857_600), complaintsPerDay: integer(10) },
};
const reason = { code: string('SPAM'), name: text };
const ready = 'the city has a catalog';
test.each([
  ['units', ready, CITY, 200, { items: eachLike(unit), nextCursor: null }],
  ['categories', ready, CITY, 200, { items: eachLike(category), nextCursor: null }],
  ['limits', ready, CITY, 200, limits],
  ['rejection-reasons', ready, CITY, 200, { items: eachLike(reason) }],
  ['units', 'the city does not exist', UNKNOWN, 404, { code: 'NOT_FOUND' }],
  ['units', 'the catalog is not ready', CITY, 503, { code: 'SERVICE_UNAVAILABLE' }],
])('STF-01 CMP-02: %s when %s', async (list, state, cityId, status, body) => {
  const path = `/api/v1/cities/${cityId}/${list}`;
  pact
    .given(state)
    .uponReceiving(`a request for ${list} when ${state}`)
    .withRequest({ method: 'GET', path, headers })
    .willRespondWith({ status, headers: status === 200 ? json : problem, body });
  await pact.executeTest(async ({ url }) => {
    const res = await new HttpUpstream(url).get({
      path,
      query: '',
      correlationId,
      headers: { [SERVICE_TOKEN_HEADER]: TOKEN },
    });
    expect(res.status).toBe(status);
  });
});
