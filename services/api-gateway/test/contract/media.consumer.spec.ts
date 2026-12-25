import { fileURLToPath } from 'node:url';
import { ASSERTION_HEADER, SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { describe, expect, test } from 'vitest';
import { HttpUpstream } from '../../src/upstream.ts';

const { boolean, datetime, eachLike, integer, like, regex, string, uuid } = MatchersV3;
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const FILE = '4b1f2a10-6d3f-4e0a-8a43-0f7c2e1d9b11';
const UNKNOWN = '00000000-0000-4000-8000-000000000000';
const TOKEN = 'contract-example';
const correlationId = '3f0c8f1e-7d3c-4a51-8a43-0f7c2e1d9b10';
const pact = new PactV3({
  consumer: 'api-gateway',
  provider: 'media-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
const time = datetime("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", '2026-12-25T12:00:00.000Z');
const address = regex('https?://.+', 'http://localhost:9000/bucket/key');
const ticket = {
  id: uuid(),
  upload: { url: address, fields: like({ key: 'x' }) },
  expiresAt: time,
};
const item = {
  ...{ id: uuid(FILE), kind: string('PHOTO'), status: string('READY'), size: integer(1000) },
  ...{ attached: boolean(false), expiresAt: time, preview: { url: address, expiresAt: time } },
};

describe.each([
  ['resident', '/api/v1/media', { kind: 'PHOTO', size: 1000, cityId: CITY }],
  ['staff', '/api/v1/staff/media', { kind: 'PHOTO', size: 1000 }],
])('CMP-03: files of a %s', (side, base, wish) => {
  const exists = `a ready file of the ${side} exists`;
  test.each([
    ['an upload request', 'POST', '/uploads', wish, 'the city accepts files', 201, ticket],
    [
      ...(['a request for unattached files', 'GET', '', undefined, exists, 200] as const),
      { items: eachLike({ ...item, cityId: uuid(CITY) }), nextCursor: null },
    ],
    ['a request for a file', 'GET', `/${FILE}`, undefined, exists, 200, item],
    ['a completed upload', 'POST', `/${FILE}/complete`, undefined, exists, 200, item],
    ['a removal', 'DELETE', `/${FILE}`, undefined, exists, 204, undefined],
    ['a request for an unknown file', 'GET', `/${UNKNOWN}`, undefined, exists, 404, undefined],
  ])('%s', async (name, method, path, body, state, status, answer) => {
    // The provider test replaces the example credentials with real ones.
    const headers = {
      [SERVICE_TOKEN_HEADER]: string(TOKEN),
      [ASSERTION_HEADER]: string(side),
      ...(body && { 'Content-Type': 'application/json' }),
    };
    const type = status < 300 ? 'application/json; charset=utf-8' : 'application/problem+json';
    pact
      .given(state)
      .uponReceiving(`${name} (${side})`)
      .withRequest({ method, path: base + path, headers, ...(body && { body }) })
      .willRespondWith({
        status,
        ...(status !== 204 && {
          headers: {
            'Content-Type': regex(`${type.split(';')[0]?.replace('+', '\\+') ?? ''}.*`, type),
          },
          body: answer ?? { code: 'NOT_FOUND' },
        }),
      });
    await pact.executeTest(async ({ url }) => {
      const res = await new HttpUpstream(url).send({
        ...{ method, path: base + path, query: '', correlationId },
        headers: {
          ...{ [SERVICE_TOKEN_HEADER]: TOKEN, [ASSERTION_HEADER]: side },
          ...(body && { 'content-type': 'application/json' }),
        },
        ...(body && { body: JSON.stringify(body) }),
      });
      expect(res.status).toBe(status);
    });
  });
});
