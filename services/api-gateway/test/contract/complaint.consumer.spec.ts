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
const TARGET = '1e7f2f3e-52c5-4c0a-9d55-3f5a5b7a1c03';
const DISTRICT = 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11';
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
const parameters = {
  ...{ complaint: COMPLAINT, object: OBJECT, category: CATEGORY, file: FILE },
  ...{ target: TARGET, district: DISTRICT },
};
const wish = { objectId: OBJECT, categoryId: CATEGORY, description: 'A pothole', mediaIds: [FILE] };
const full = { ...wish, description: 'A pothole at the gate' };
const query = { objectId: OBJECT, categoryId: CATEGORY };
const WAITS = 'a complaint waits in the unit of the executor';
const CLOSED = 'a closed complaint of the resident exists';
const REOPENED = 'a reopened complaint of the resident exists';
const FOLLOWED = 'the resident follows a rejected complaint';
const EVIDENCE = 'a decided complaint has evidence that can be hidden';
const TAKEN = 'the executor works on a complaint and has a ready file';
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
const unit = { id: uuid(), name };
const entry = {
  ...{ ...base, object, unit, number: integer(100_001), version: integer(1) },
  ...{ isPriority: boolean(false), districtId: uuid(DISTRICT), assigned: string('NONE') },
  ...{ dueAt: time, timeZone: string('Europe/Kyiv'), cityId: uuid() },
};
const done = (status: string, version: number) => ({ id: COMPLAINT, status, version });
const action = (title: string, state: string, name: string, body: object, answer: object) => ({
  ...{ name: title, state, call: id(`POST /staff/complaints/:id/${name}`), body, answer },
  status: 200,
});
const staffFile = {
  ...{ id: uuid(FILE), kind: string('PHOTO'), status: string('READY') },
  isHidden: boolean(false),
};
/** The portal admin decides, and these are the calls of the moderation section. */
const adminCases: Case[] = [
  {
    ...{ name: 'the waiting list', state: WAITS, call: 'GET /staff/moderation', status: 200 },
    query: { limit: '100' },
    answer: page({
      ...{ ...base, object, number: integer(100_001), districtId: uuid(DISTRICT) },
      ...{ timeZone: string('Europe/Kyiv'), filesProcessing: boolean(false) },
    }),
  },
  {
    ...{ name: 'a first decision', state: WAITS, status: 200 },
    call: id('POST /staff/complaints/:id/moderation'),
    body: { moderationVersion: 0, text: 'HIDE', files: [{ id: FILE, hidden: false }] },
    answer: { id: COMPLAINT, moderationVersion: 1 },
  },
  {
    ...{ name: 'hiding evidence', state: EVIDENCE, status: 200 },
    call: id('POST /staff/complaints/:id/moderation'),
    body: { moderationVersion: 1, files: [{ id: FILE, hidden: true }], comment: 'A face' },
    answer: { id: COMPLAINT, moderationVersion: 2 },
  },
  {
    ...{ name: 'a decision on an old version', state: WAITS, status: 409 },
    call: id('POST /staff/complaints/:id/moderation'),
    body: { moderationVersion: 9, text: 'SHOW', files: [{ id: FILE, hidden: false }] },
    answer: { code: 'VERSION_CONFLICT' },
  },
  {
    ...{ name: 'the card of a reopened complaint', state: REOPENED, status: 200 },
    call: id('GET /staff/complaints/:id'),
    answer: {
      ...{ id: COMPLAINT, status: 'OPEN', reopened: true, canModerate: true, evidence: [] },
      moderationVersion: integer(1),
      earlierEvidence: eachLike({
        ...{ closedAt: time, closingComment: string('Repaired'), files: eachLike(staffFile) },
      }),
    },
  },
];
const staffCases: Case[] = [
  {
    ...{ name: 'the queue of a unit', state: WAITS, call: 'GET /staff/complaints', status: 200 },
    ...{ query: { status: 'OPEN', limit: '10' } },
    answer: { ...page(entry), unitsUnavailable: boolean(false) },
  },
  {
    ...{ name: 'the units of a person', state: WAITS, status: 200 },
    call: 'GET /staff/complaints/units',
    answer: {
      items: eachLike({ ...unit, districtId: uuid(DISTRICT), active: boolean(true) }),
      categories: eachLike({ id: uuid(), name: unit.name, enabled: boolean(true) }),
      districts: eachLike({ id: uuid(DISTRICT), name: unit.name }),
    },
  },
  {
    ...{ name: 'the card of a complaint', state: WAITS, status: 200 },
    call: id('GET /staff/complaints/:id'),
    answer: {
      ...{ ...entry, objectId: uuid(OBJECT), moderationStatus: string('PENDING') },
      ...{ description: string('A pothole'), subscriberCount: integer(0), evidence: [] },
      files: eachLike(staffFile),
      ...{ moderationVersion: integer(0), canModerate: boolean(false), earlierEvidence: [] },
      log: eachLike({
        ...{ at: time, action: string('submit'), actor: string('RESIDENT') },
        toStatus: string('OPEN'),
      }),
      actions: ['take', 'transfer', 'reject'],
      ...{ filesUnavailable: boolean(false), namesUnavailable: boolean(false) },
      unitsUnavailable: boolean(false),
    },
  },
  action('taking', WAITS, 'take', { version: 1 }, done('IN_PROGRESS', 2)),
  {
    ...{ name: 'taking an old version', state: WAITS, body: { version: 9 }, status: 409 },
    ...{ call: id('POST /staff/complaints/:id/take'), answer: { code: 'VERSION_CONFLICT' } },
  },
  action('releasing', TAKEN, 'release', { version: 2, comment: 'Not mine' }, done('OPEN', 3)),
  action(
    ...(['transferring', TAKEN, 'transfer'] as const),
    { version: 2, categoryId: TARGET, districtId: DISTRICT, comment: 'Electrical' },
    done('OPEN', 3),
  ),
  action(
    ...(['rejecting', TAKEN, 'reject'] as const),
    { version: 2, reason: 'DUPLICATE', comment: 'Same as another' },
    done('REJECTED', 3),
  ),
  action(
    ...(['resolving', TAKEN, 'close'] as const),
    { version: 2, evidenceMediaIds: [FILE], comment: 'Repaired' },
    done('CLOSED', 3),
  ),
  {
    ...{ name: 'resolving without evidence', state: TAKEN, status: 422 },
    call: id('POST /staff/complaints/:id/close'),
    body: { version: 2, evidenceMediaIds: [] },
    answer: { code: 'EVIDENCE_REQUIRED' },
  },
];
const cases: Case[] = [
  {
    ...{ name: 'a public complaint after a reopening', state: REOPENED, isPublic: true },
    ...{ call: id('GET /complaints/:id'), status: 200 },
    answer: {
      ...{ ...base, evidence: [], notShown: { content: string('DESCRIPTION') } },
      earlierEvidence: eachLike({
        closedAt: time,
        files: eachLike({ kind: string('PHOTO') }),
      }),
    },
  },
  {
    ...{ name: 'an own complaint after a reopening', state: REOPENED, status: 200 },
    call: id('GET /me/complaints/:id'),
    answer: {
      ...{ id: COMPLAINT, descriptionHidden: true, canReopen: false, version: integer(4) },
      earlierEvidence: eachLike({
        ...{ closedAt: time, closingComment: string('Repaired'), reopenedAt: time },
        ...{ reopenReason: string('Again'), files: eachLike({ kind: string('PHOTO') }) },
      }),
    },
  },
  {
    ...{ name: 'an own closed complaint', state: CLOSED, status: 200 },
    call: id('GET /me/complaints/:id'),
    answer: {
      ...{ id: COMPLAINT, status: 'CLOSED', version: 3, reopenUntil: time, canReopen: true },
      ...{ objectId: uuid(OBJECT), districtId: uuid(DISTRICT), earlierEvidence: [] },
    },
  },
  {
    ...{ name: 'a reopening', state: CLOSED, call: id('POST /complaints/:id/reopen'), status: 200 },
    body: { version: 3, reason: 'The hole is back' },
    answer: done('OPEN', 4),
  },
  {
    ...{ name: 'a reopening without a reason', state: CLOSED, status: 400 },
    ...{ call: id('POST /complaints/:id/reopen'), body: { version: 3, reason: ' ' } },
    answer: { code: 'VALIDATION_FAILED', errors: [{ field: 'reason', reason: 'REQUIRED' }] },
  },
  {
    ...{ name: 'a rejected complaint that the resident follows', state: FOLLOWED, status: 200 },
    call: id('GET /me/followed-complaints/:id'),
    answer: {
      ...{ id: COMPLAINT, status: 'REJECTED', category, createdAt: time, rejectedAt: time },
      ...{ timeZone: string('Europe/Kyiv'), reason: { name } },
    },
  },
  {
    ...{ name: 'a complaint that is not rejected', state: OTHERS, status: 404 },
    ...{ call: id('GET /me/followed-complaints/:id'), answer: { code: 'NOT_FOUND' } },
  },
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

test.each([...cases, ...staffCases, ...adminCases])(
  'CMP-09 HIS-01 PRT-01 LIF-03: $name',
  async (it) => {
    const [method = '', route = ''] = it.call.split(' ');
    const path = `/api/v1${route}`;
    const real = {
      [SERVICE_TOKEN_HEADER]: TOKEN,
      ...(!it.isPublic && { [ASSERTION_HEADER]: 'resident' }),
      ...(it.body && { 'content-type': 'application/json' }),
      ...(it.call === 'POST /complaints' && { 'idempotency-key': KEY }),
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
  },
);
