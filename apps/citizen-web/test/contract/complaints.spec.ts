import { fileURLToPath } from 'node:url';
import { MatchersV3, PactV3 } from '@pact-foundation/pact';
import { expect, test } from 'vitest';
import { ApiClient, ApiError } from '../../src/api.ts';
import { actAsBrowser } from './browser.ts';

const { boolean, eachLike, integer, like, nullValue, regex, string, uuid } = MatchersV3;
const ORIGIN = 'http://localhost:5173';
const COOKIE = '__Host-msrp_resident=resident-session';
const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const HOUSE = '5d1f3f0e-3c7a-4a52-9c1e-2f6b8d7a9e01';
const CATEGORY = '1e7f2f3e-52c5-4c0a-9d55-3f5a5b7a1c02';
const COMPLAINT = '2c1f2a10-6d3f-4e0a-8a43-0f7c2e1d9b22';
const UNKNOWN = '00000000-0000-4000-8000-000000000000';
const FILE = '4b1f2a10-6d3f-4e0a-8a43-0f7c2e1d9b11';
const KEY = '9a1f2a10-6d3f-4e0a-8a43-0f7c2e1d9b33';

const browser = actAsBrowser(ORIGIN);
const pact = new PactV3({
  consumer: 'citizen-web',
  provider: 'api-gateway',
  dir: fileURLToPath(new URL('../../../../pacts', import.meta.url)),
  logLevel: 'warn',
});

const time = regex('\\d{4}-\\d{2}-\\d{2}T[\\d:.]+Z', '2026-12-25T12:00:00Z');
const name = { uk: string('Назва'), en: string('Name') };
const link = { url: string('http://localhost:9000/media/preview'), expiresAt: time };
const status = regex('^(OPEN|IN_PROGRESS|CLOSED|REJECTED)$', 'OPEN');
const base = {
  ...{ id: uuid(COMPLAINT), category: { id: uuid(CATEGORY), name }, status, createdAt: time },
  ...{ timeZone: string('Europe/Kyiv') },
};
const object = { type: string('BUILDING'), title: name, detail: nullValue(), districtName: name };
const place = { cityId: uuid(CITY), districtId: uuid(), objectId: uuid(HOUSE) };
const own = { ...base, object, number: integer(100_001), failedFiles: string('NONE') };
const photo = { kind: string('PHOTO'), preview: link, file: link };
const media = {
  ...{ id: uuid(FILE), kind: string('PHOTO'), status: string('PROCESSING'), size: integer(1000) },
  attached: boolean(false),
};
const page = (item: object) => ({ items: eachLike(item), nextCursor: nullValue() });
const wish = {
  ...{ objectId: HOUSE, categoryId: CATEGORY, description: 'A pothole at the gate' },
  mediaIds: [FILE],
};
const again = { version: 5, reason: 'The hole is back' };
const upload = { kind: 'PHOTO' as const, size: 1000, cityId: CITY };

const READY = 'complaints can be submitted';
interface Case {
  readonly name: string;
  readonly state?: string;
  readonly call: string;
  readonly query?: Record<string, string>;
  readonly body?: object;
  readonly headers?: Record<string, string>;
  readonly isPublic?: boolean;
  readonly status: number;
  readonly answer?: object;
  readonly retryAfter?: string;
  readonly run: (api: ApiClient) => Promise<unknown>;
  readonly expected?: unknown;
}
const refusal = (code: string, errors?: object[]) => ({ code, ...(errors && { errors }) });
const cases: Case[] = [
  {
    ...{ name: 'the categories of a city', isPublic: true, status: 200 },
    call: `GET /cities/${CITY}/categories`,
    answer: page({ id: uuid(CATEGORY), name, examples: name, enabled: boolean(true) }),
    run: (api) => api.listCategories(CITY),
  },
  {
    ...{ name: 'the limits of a city', isPublic: true, status: 200 },
    call: `GET /cities/${CITY}/limits`,
    answer: {
      ...{ maxPhotos: integer(5), maxPhotoBytes: integer(10_485_760), maxVideos: integer(1) },
      ...{ maxVideoBytes: integer(104_857_600) },
    },
    run: (api) => api.getLimits(CITY),
  },
  {
    ...{ name: 'the history of an object', isPublic: true, status: 200 },
    call: `GET /objects/${HOUSE}/complaints`,
    answer: page({ ...base, ...place }),
    run: (api) => api.objectHistory(HOUSE, null),
  },
  {
    ...{ name: 'more of the history', isPublic: true, status: 200, query: { cursor: 'x/y' } },
    call: `GET /objects/${HOUSE}/complaints`,
    answer: page({ ...base, ...place }),
    run: (api) => api.objectHistory(HOUSE, 'x/y'),
  },
  {
    ...{ name: 'a public complaint', isPublic: true, status: 200 },
    call: `GET /complaints/${COMPLAINT}`,
    answer: {
      ...{ ...base, ...place, object, files: [], evidence: eachLike(photo) },
      notShown: {
        content: regex('^(ALL|DESCRIPTION|FILES|ALL_FILES|DESCRIPTION_AND_FILES)$', 'FILES'),
        evidence: regex('^(SOME|ALL)$', 'SOME'),
      },
      earlierEvidence: eachLike({ closedAt: time, files: eachLike(photo) }),
      filesUnavailable: boolean(false),
    },
    run: (api) => api.getComplaint(COMPLAINT),
  },
  {
    ...{ name: 'an unknown complaint', isPublic: true, status: 404 },
    ...{ call: `GET /complaints/${UNKNOWN}`, answer: refusal('NOT_FOUND') },
    run: (api) => api.getComplaint(UNKNOWN),
  },
  {
    ...{ name: 'own complaints', call: 'GET /me/complaints', status: 200, answer: page(own) },
    run: (api) => api.ownComplaints(null, null),
  },
  {
    ...{ name: 'own complaints about an object', call: 'GET /me/complaints', status: 200 },
    ...{ query: { objectId: HOUSE }, answer: page(own) },
    run: (api) => api.ownComplaints(HOUSE, null),
  },
  {
    ...{ name: 'an own complaint', call: `GET /me/complaints/${COMPLAINT}`, status: 200 },
    answer: {
      ...{ ...own, description: string('A pothole'), evidence: [] },
      ...{ ...place, version: integer(5), canReopen: boolean(true), reopenUntil: time },
      descriptionHidden: boolean(true),
      files: eachLike({ ...photo, status: string('READY'), isHidden: boolean(true) }),
      earlierEvidence: eachLike({
        ...{ closedAt: time, closingComment: string('Done'), reopenedAt: time },
        reopenReason: string('Again'),
        files: eachLike({ ...photo, isHidden: boolean(true) }),
      }),
      filesUnavailable: boolean(false),
    },
    run: (api) => api.getOwnComplaint(COMPLAINT),
  },
  {
    ...{ name: 'a reopening', call: `POST /complaints/${COMPLAINT}/reopen`, status: 200 },
    ...{ body: again, answer: { id: uuid(COMPLAINT), status, version: integer(6) } },
    run: (api) => api.reopen(COMPLAINT, again),
  },
  {
    ...{ name: 'a reopening that is too late', state: 'the time for reopening has ended' },
    ...{ call: `POST /complaints/${COMPLAINT}/reopen`, body: again, status: 409 },
    answer: refusal('REOPEN_WINDOW_EXPIRED'),
    run: (api) => api.reopen(COMPLAINT, again),
    expected: { status: 409, code: 'REOPEN_WINDOW_EXPIRED' },
  },
  {
    ...{ name: 'a reopening of a complaint that has changed', state: 'the complaint has changed' },
    ...{ call: `POST /complaints/${COMPLAINT}/reopen`, body: again, status: 409 },
    answer: refusal('VERSION_CONFLICT'),
    run: (api) => api.reopen(COMPLAINT, again),
    expected: { status: 409, code: 'VERSION_CONFLICT' },
  },
  {
    ...{ name: 'a rejected complaint that is followed', status: 200 },
    call: `GET /me/followed-complaints/${COMPLAINT}`,
    answer: {
      ...{ id: uuid(COMPLAINT), status: string('REJECTED'), category: base.category },
      ...{ createdAt: time, rejectedAt: time, timeZone: string('Europe/Kyiv'), reason: { name } },
    },
    run: (api) => api.getFollowedComplaint(COMPLAINT),
  },
  {
    ...{ name: 'similar complaints', call: 'GET /me/similar-complaints', status: 200 },
    query: { objectId: HOUSE, categoryId: CATEGORY },
    answer: page({ ...base, own: boolean(false), subscribed: boolean(false) }),
    run: (api) => api.similarComplaints(HOUSE, CATEGORY, null),
  },
  {
    ...{ name: 'the relation to a complaint', status: 200 },
    call: `GET /complaints/${COMPLAINT}/subscription`,
    answer: { own: boolean(false), subscribed: boolean(false) },
    run: (api) => api.getSubscription(COMPLAINT),
  },
  {
    ...{ name: 'joining', call: `PUT /complaints/${COMPLAINT}/subscription`, status: 204 },
    run: (api) => api.setSubscribed(COMPLAINT, true),
  },
  {
    ...{ name: 'leaving', call: `DELETE /complaints/${COMPLAINT}/subscription`, status: 204 },
    run: (api) => api.setSubscribed(COMPLAINT, false),
  },
  {
    ...{ name: 'a submission', call: 'POST /complaints', body: wish, status: 201 },
    headers: { 'Idempotency-Key': KEY },
    answer: { id: uuid(), number: integer(100_001) },
    run: (api) => api.submitComplaint(wish, KEY),
  },
  {
    ...{ name: 'a submission over the daily limit', state: 'the daily limit is reached' },
    ...{ call: 'POST /complaints', body: wish, headers: { 'Idempotency-Key': KEY }, status: 429 },
    ...{ answer: refusal('DAILY_LIMIT_REACHED'), retryAfter: '3600' },
    run: (api) => api.submitComplaint(wish, KEY),
    expected: { status: 429, code: 'DAILY_LIMIT_REACHED', retryAfter: 3600 },
  },
  {
    ...{ name: 'a submission with a lost file', state: 'a file of the complaint is gone' },
    ...{ call: 'POST /complaints', body: wish, headers: { 'Idempotency-Key': KEY }, status: 404 },
    answer: refusal('NOT_FOUND', [{ field: 'mediaIds[0]', reason: 'FILE_UNAVAILABLE' }]),
    run: (api) => api.submitComplaint(wish, KEY),
    expected: { errors: [{ field: 'mediaIds[0]', reason: 'FILE_UNAVAILABLE' }] },
  },
  {
    ...{ name: 'a submission with a used key', state: 'the key was used for other content' },
    ...{ call: 'POST /complaints', body: wish, headers: { 'Idempotency-Key': KEY }, status: 409 },
    answer: refusal('CONFLICT', [{ field: 'Idempotency-Key', reason: 'REUSED' }]),
    run: (api) => api.submitComplaint(wish, KEY),
    expected: { errors: [{ field: 'Idempotency-Key', reason: 'REUSED' }] },
  },
  {
    ...{ name: 'files without a complaint', call: 'GET /media', status: 200 },
    answer: page({ ...media, cityId: uuid(CITY), expiresAt: time }),
    run: (api) => api.listMedia(),
  },
  {
    ...{ name: 'permission to upload', call: 'POST /media/uploads', body: upload, status: 201 },
    answer: {
      ...{ id: uuid(FILE), expiresAt: time },
      upload: { url: string('http://localhost:9000/uploads'), fields: like({ key: 'k' }) },
    },
    run: (api) => api.createUpload(upload),
  },
  {
    ...{ name: 'the end of an upload', call: `POST /media/${FILE}/complete`, status: 200 },
    answer: media,
    run: (api) => api.completeUpload(FILE),
  },
  {
    ...{ name: 'the state of a file', call: `GET /media/${FILE}`, status: 200, answer: media },
    run: (api) => api.getMedia(FILE),
  },
  {
    ...{ name: 'the removal of a file', call: `DELETE /media/${FILE}`, status: 204 },
    run: (api) => api.deleteMedia(FILE),
  },
];

test.each(cases)('stage1-complaints CMP-09 HIS-01 CMP-11: $name', async (it) => {
  const [method = '', route = ''] = it.call.split(' ');
  if (!it.isPublic) browser.cookie = COOKIE;
  const type = it.status < 300 ? 'application/json' : 'application/problem+json';
  pact
    .given(it.state ?? READY)
    .uponReceiving(it.name)
    .withRequest({
      ...{ method, path: `/api/v1${route}` },
      ...(it.query && { query: it.query }),
      headers: {
        ...(method !== 'GET' && { Origin: ORIGIN, 'x-msrp-csrf': '1' }),
        ...(!it.isPublic && { Cookie: COOKIE }),
        ...(it.body && { 'Content-Type': 'application/json' }),
        ...it.headers,
      },
      ...(it.body && { body: it.body }),
    })
    .willRespondWith({
      status: it.status,
      ...(it.answer && {
        headers: {
          'Content-Type': type,
          ...(it.retryAfter && { 'Retry-After': it.retryAfter }),
        },
        body: it.answer,
      }),
    });
  await pact.executeTest(async ({ url }) => {
    const answer = it.run(new ApiClient(url));
    if (it.status < 300) {
      if (it.answer) expect(await answer).toBeTruthy();
      else await answer;
      return;
    }
    const error: unknown = await answer.catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject(it.expected ?? { status: it.status });
  });
});
