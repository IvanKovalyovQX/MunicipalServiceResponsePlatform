import type {
  CityLimits,
  ComplaintHistoryPage,
  ComplaintSubscription,
  MediaItem,
  OwnComplaint,
  OwnComplaintPage,
  ProblemCode,
  PublicComplaint,
  SimilarComplaintPage,
  SubmittedComplaint,
  UnattachedMediaPage,
  UploadTicket,
} from '@msrp/contracts';
import type { ForwardRequest, Upstream, UpstreamResponse } from '../../src/upstream.ts';

const CITY = '7c0e5a52-6a0b-4b53-9d0c-6b1f0f6f0a01';
const HOUSE = '5d1f3f0e-3c7a-4a52-9c1e-2f6b8d7a9e01';
const COMPLAINT = '2c1f2a10-6d3f-4e0a-8a43-0f7c2e1d9b22';
const FILE = '4b1f2a10-6d3f-4e0a-8a43-0f7c2e1d9b11';
const time = '2026-12-25T12:00:00Z';
const link = { url: 'http://localhost:9000/media/file', expiresAt: time };
const place = { cityId: CITY, districtId: 'b3b8f6a2-0c57-4c36-8a53-9f6a1f0e2d11' };
const base = {
  id: COMPLAINT,
  category: {
    id: '1e7f2f3e-52c5-4c0a-9d55-3f5a5b7a1c02',
    name: { uk: 'Дорожнє покриття', en: 'Road surfacing' },
  },
  status: 'OPEN' as const,
  ...{ createdAt: time, timeZone: 'Europe/Kyiv' },
};
const object = {
  type: 'BUILDING' as const,
  title: { uk: 'вулиця Центральна, 4', en: 'Tsentralna Street, 4' },
  detail: null,
  districtName: { uk: 'Подільський район', en: 'Podilskyi District' },
};
const photo = { kind: 'PHOTO' as const, preview: link, file: link };
const own = { ...base, ...{ cityId: CITY, object, number: 100_001, failedFiles: 'NONE' as const } };
const media = {
  ...{ id: FILE, kind: 'PHOTO' as const, status: 'PROCESSING' as const, size: 1000 },
  ...{ attached: false, expiresAt: time },
};

const history: ComplaintHistoryPage = {
  items: [{ ...base, ...place, objectId: HOUSE, object }],
  nextCursor: null,
};
const publicComplaint: PublicComplaint = {
  ...{ ...base, ...place, objectId: HOUSE, object, files: [], evidence: [photo] },
  filesUnavailable: false,
};
const ownPage: OwnComplaintPage = { items: [own], nextCursor: null };
const ownComplaint: OwnComplaint = {
  ...{ ...own, description: 'A pothole', evidence: [], filesUnavailable: false },
  files: [{ ...photo, status: 'READY' }],
};
const similar: SimilarComplaintPage = {
  items: [{ ...base, ...place, objectId: HOUSE, object, own: false, subscribed: false }],
  nextCursor: null,
};
const subscription: ComplaintSubscription = { own: false, subscribed: false };
const submitted: SubmittedComplaint = { id: COMPLAINT, number: 100_001 };
const files: UnattachedMediaPage = { items: [{ ...media, cityId: CITY }], nextCursor: null };
const ticket: UploadTicket = {
  ...{ id: FILE, expiresAt: time },
  upload: { url: 'http://localhost:9000/uploads', fields: { key: 'quarantine/1' } },
};
const item: MediaItem = media;
export const limits: CityLimits = {
  ...{ maxPhotos: 5, maxPhotoBytes: 10_485_760, maxVideos: 1, maxVideoBytes: 104_857_600 },
  complaintsPerDay: 10,
};

const reply = (status: number, body?: unknown): UpstreamResponse => ({
  ...{ status, contentType: 'application/json' },
  body: body === undefined ? '' : JSON.stringify(body),
});
const problem = (
  status: number,
  code: ProblemCode,
  field?: { field: string; reason: string },
  headers?: Record<string, string>,
): UpstreamResponse => ({
  ...{ status, contentType: 'application/problem+json', headers },
  body: JSON.stringify({ code, ...(field && { errors: [field] }) }),
});

const REFUSALS: Record<string, UpstreamResponse> = {
  'the daily limit is reached': problem(429, 'DAILY_LIMIT_REACHED', undefined, {
    'retry-after': '3600',
  }),
  'a file of the complaint is gone': problem(404, 'NOT_FOUND', {
    ...{ field: 'mediaIds[0]', reason: 'FILE_UNAVAILABLE' },
  }),
  'the key was used for other content': problem(409, 'CONFLICT', {
    ...{ field: 'Idempotency-Key', reason: 'REUSED' },
  }),
};
const ANSWERS: Record<string, UpstreamResponse> = {
  [`GET /objects/${HOUSE}/complaints`]: reply(200, history),
  [`GET /complaints/${COMPLAINT}`]: reply(200, publicComplaint),
  'GET /me/complaints': reply(200, ownPage),
  [`GET /me/complaints/${COMPLAINT}`]: reply(200, ownComplaint),
  'GET /me/similar-complaints': reply(200, similar),
  [`GET /complaints/${COMPLAINT}/subscription`]: reply(200, subscription),
  [`PUT /complaints/${COMPLAINT}/subscription`]: reply(204),
  [`DELETE /complaints/${COMPLAINT}/subscription`]: reply(204),
  'POST /complaints': reply(201, submitted),
  'GET /media': reply(200, files),
  'POST /media/uploads': reply(201, ticket),
  [`POST /media/${FILE}/complete`]: reply(200, item),
  [`GET /media/${FILE}`]: reply(200, item),
  [`DELETE /media/${FILE}`]: reply(204),
};
export const COMPLAINT_STATES = ['complaints can be submitted', ...Object.keys(REFUSALS)];

/** complaint-service and media-service as their own contracts describe them. */
export function createComplaintStub() {
  let state = '';
  const send = ({ method, path }: ForwardRequest): Promise<UpstreamResponse> => {
    const operation = `${method} ${path.replace('/api/v1', '')}`;
    return Promise.resolve(REFUSALS[state] ?? ANSWERS[operation] ?? problem(404, 'NOT_FOUND'));
  };
  const upstream: Upstream = { send, get: (request) => send({ ...request, method: 'GET' }) };
  const setState = (name: string) => () => {
    state = name;
    return Promise.resolve();
  };
  return { options: { upstream, serviceToken: 'contract' }, setState };
}
