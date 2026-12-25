import { fileURLToPath } from 'node:url';
import { ASSERTION_HEADER, SERVICE_TOKEN_HEADER } from '@msrp/service-kit';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { HttpUpstream } from '../../src/upstream.ts';

const { boolean, eachLike, integer, regex, string, uuid } = MatchersV3;
const COMPLAINT = '2c1f2a10-6d3f-4e0a-8a43-0f7c2e1d9b22';
const OBJECT = '5d1f3f0e-3c7a-4a52-9c1e-2f6b8d7a9e01';
const CATEGORY = '1e7f2f3e-52c5-4c0a-9d55-3f5a5b7a1c02';
const FILE = '4b1f2a10-6d3f-4e0a-8a43-0f7c2e1d9b11';
const KEY = '9a1f2a10-6d3f-4e0a-8a43-0f7c2e1d9b33';
const UNKNOWN = '00000000-0000-4000-8000-000000000000';
const TOKEN = 'contract-example';
const pact = new PactV3({
  consumer: 'api-gateway',
  provider: 'complaint-service',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});
const time = regex('\\d{4}-\\d{2}-\\d{2}T[\\d:.]+Z', '2026-12-25T12:00:00.000Z');
const name = { uk: string('Назва'), en: string('Name') };
const category = { id: uuid(CATEGORY), name };
const base = { id: uuid(COMPLAINT), category, status: string('OPEN'), createdAt: time };
const object = { type: string('BUILDING'), title: name, districtName: name };
const FREE = 'a resident has a ready file';
const EXISTS = 'a complaint of the resident exists';
const OTHERS = 'a complaint of somebody else exists';
const parameters = { complaint: COMPLAINT, object: OBJECT, category: CATEGORY, file: FILE };
const wish = { objectId: OBJECT, categoryId: CATEGORY, description: 'A pothole', mediaIds: [FILE] };
const full = { ...wish, description: 'A pothole at the gate' };
const query = { objectId: OBJECT, categoryId: CATEGORY };
const id = (path: string) => path.replace(':id', COMPLAINT);

interface Case {
  readonly name: string;
  readonly state: string;
  readonly call: string;
  readonly query?: Record<string, string>;
  readonly body?: object;
  readonly isPublic?: boolean;
  readonly status: number;
  readonly answer?: object;
}
const page = (item: object) => ({ items: eachLike(item), nextCursor: null });
const cases: Case[] = [
  {
    ...{ name: 'the history of an object', state: EXISTS, isPublic: true, status: 200 },
    ...{ call: `GET /objects/${OBJECT}/complaints`, answer: page(base) },
  },
  {
    ...{ name: 'a public complaint', state: EXISTS, isPublic: true, status: 200 },
    call: id('GET /complaints/:id'),
    answer: { ...base, object, files: [], evidence: [], filesUnavailable: boolean(false) },
  },
  {
    ...{ name: 'an unknown complaint', state: EXISTS, isPublic: true, status: 404 },
    ...{ call: `GET /complaints/${UNKNOWN}`, answer: { code: 'NOT_FOUND' } },
  },
  {
    ...{ name: 'a submission', state: FREE, call: 'POST /complaints', body: full, status: 201 },
    answer: { id: uuid(), number: integer(100_001) },
  },
  {
    ...{ name: 'a short description', state: FREE, call: 'POST /complaints', body: wish },
    status: 400,
    answer: {
      code: 'VALIDATION_FAILED',
      errors: [{ field: 'description', reason: 'TOO_SHORT' }],
    },
  },
  {
    ...{ name: 'own complaints', state: EXISTS, call: 'GET /me/complaints', status: 200 },
    answer: page({ ...base, object, number: integer(100_001), failedFiles: string('NONE') }),
  },
  {
    ...{ name: 'an own complaint', state: EXISTS, call: id('GET /me/complaints/:id'), status: 200 },
    answer: {
      ...{ ...base, object, number: integer(100_001), description: string('A pothole') },
      ...{ files: eachLike({ kind: string('PHOTO'), status: string('READY') }), evidence: [] },
    },
  },
  {
    ...{ name: 'similar complaints', state: OTHERS, call: 'GET /me/similar-complaints', query },
    ...{ status: 200, answer: page({ ...base, own: boolean(false), subscribed: boolean(false) }) },
  },
  {
    ...{ name: 'the relation to a complaint', state: OTHERS, status: 200 },
    call: id('GET /complaints/:id/subscription'),
    answer: { own: false, subscribed: false },
  },
  {
    ...{ name: 'joining a complaint', state: OTHERS, status: 204 },
    call: id('PUT /complaints/:id/subscription'),
  },
  {
    ...{ name: 'leaving a complaint', state: OTHERS, status: 204 },
    call: id('DELETE /complaints/:id/subscription'),
  },
];

test.each(cases)('CMP-09 HIS-01: $name', async (it) => {
  const [method = '', route = ''] = it.call.split(' ');
  const path = `/api/v1${route}`;
  const real = {
    [SERVICE_TOKEN_HEADER]: TOKEN,
    ...(!it.isPublic && { [ASSERTION_HEADER]: 'resident' }),
    ...(it.body && { 'content-type': 'application/json', 'idempotency-key': KEY }),
  };
  // The provider test replaces the example credentials with real ones.
  const examples = Object.entries(real).map(([header, value]) => [
    header,
    header.startsWith('x-msrp') ? string(value) : value,
  ]);
  const type = it.status < 300 ? 'application/json' : 'application/problem+json';
  pact
    .given(it.state, parameters)
    .uponReceiving(it.name)
    .withRequest({
      ...{ method, path, headers: Object.fromEntries(examples) as Record<string, string> },
      ...(it.query && { query: it.query }),
      ...(it.body && { body: it.body }),
    })
    .willRespondWith({
      status: it.status,
      ...(it.answer && {
        headers: { 'Content-Type': regex(`${type.replace('+', '\\+')}.*`, type) },
        body: it.answer,
      }),
    });
  await pact.executeTest(async ({ url }) => {
    const search = it.query ? `?${new URLSearchParams(it.query).toString()}` : '';
    const response = await new HttpUpstream(url).send({
      ...{ method, path, query: search, headers: real, correlationId: COMPLAINT },
      ...(it.body && { body: JSON.stringify(it.body) }),
    });
    expect(response.status).toBe(it.status);
  });
});
