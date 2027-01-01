import { fileURLToPath } from 'node:url';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { HttpComplaints } from '../../src/infrastructure/http-complaints.ts';

const { eachLike, integer, uuid, string } = MatchersV3;
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const OBJECT = '5d1f3f0e-3c7a-4a52-9c1e-2f6b8d7a9e01';
const DISTRICT = 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11';
const TOKEN = 'contract-example';
const pact = new PactV3({
  consumer: 'geo-service',
  provider: 'complaint-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
const json = { 'Content-Type': 'application/json' };

test.each([
  {
    ...{ state: 'a city has open complaints', token: TOKEN, status: 200 },
    answer: {
      objects: eachLike({ objectId: uuid(OBJECT), count: integer(1) }),
      districts: eachLike({ districtId: uuid(DISTRICT), count: integer(1) }),
    },
    counted: [[OBJECT, 1]],
  },
  {
    ...{ state: 'nobody knows the city', token: TOKEN, status: 200 },
    ...{ answer: { objects: [], districts: [] }, counted: [] },
  },
  // The provider test leaves this credential as it is.
  { state: 'the credential is wrong', token: 'wrong', status: 401, answer: null, counted: [] },
])(
  'stage3-map-publish AC-01 AC-07 (answers only) ADM-04: $state',
  async ({ state, token, status, answer, counted }) => {
    pact
      .given(state, { city: CITY })
      .uponReceiving(`a question of geo-service when ${state}`)
      .withRequest({
        ...{ method: 'GET', path: `/internal/cities/${CITY}/open-complaints` },
        headers: { [SERVICE_TOKEN_HEADER]: token === TOKEN ? string(TOKEN) : token },
      })
      .willRespondWith(answer ? { status, headers: json, body: answer } : { status });
    await pact.executeTest(async ({ url }) => {
      const found = new HttpComplaints(url, token).count(CITY);
      if (!answer) await expect(found).rejects.toThrow('status 401');
      else expect([...(await found).objects]).toEqual(counted);
    });
  },
);
