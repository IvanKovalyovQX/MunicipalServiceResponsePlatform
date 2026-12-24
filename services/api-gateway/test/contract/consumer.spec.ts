import { fileURLToPath } from 'node:url';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { HttpUpstream } from '../../src/upstream.ts';

const { eachLike, uuid, string } = MatchersV3;
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const correlationId = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
const pact = new PactV3({
  consumer: 'api-gateway',
  provider: 'geo-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
const json = { 'Content-Type': 'application/json' };
const problem = {
  'Content-Type': 'application/problem+json',
};

test('lists cities', async () => {
  pact
    .given('a published city exists')
    .uponReceiving('a request for cities')
    .withRequest({ method: 'GET', path: '/api/v1/cities' })
    .willRespondWith({ status: 200, headers: json, body: { items: eachLike({ id: uuid(CITY) }) } });
  await pact.executeTest(async ({ url }) => {
    const res = await new HttpUpstream(url).get({
      path: '/api/v1/cities',
      query: '',
      correlationId,
    });
    expect(res.status).toBe(200);
  });
});

test('lists districts', async () => {
  pact
    .given('a published city exists')
    .uponReceiving('a request for districts')
    .withRequest({ method: 'GET', path: `/api/v1/cities/${CITY}/districts` })
    .willRespondWith({ status: 200, headers: json, body: { items: eachLike({ id: uuid() }) } });
  await pact.executeTest(async ({ url }) => {
    const path = `/api/v1/cities/${CITY}/districts`;
    const res = await new HttpUpstream(url).get({ path, query: '', correlationId });
    expect(res.status).toBe(200);
  });
});

test('passes on an unknown city', async () => {
  const path = '/api/v1/cities/00000000-0000-4000-8000-000000000000/districts';
  pact
    .given('the city does not exist')
    .uponReceiving('a request for districts of an unknown city')
    .withRequest({ method: 'GET', path })
    .willRespondWith({
      status: 404,
      headers: problem,
      body: { code: 'NOT_FOUND', title: string('City not found') },
    });
  await pact.executeTest(async ({ url }) => {
    const res = await new HttpUpstream(url).get({ path, query: '', correlationId });
    expect(res.status).toBe(404);
  });
});
