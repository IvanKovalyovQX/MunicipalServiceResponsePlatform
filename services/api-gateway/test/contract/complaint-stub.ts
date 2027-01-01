import type {
  CityLimits,
  ComplaintHistoryPage,
  ComplaintSubscription,
  FollowedComplaint,
  MediaItem,
  ModerationPage,
  ModerationResult,
  OwnComplaint,
  OwnComplaintPage,
  ProblemCode,
  PublicComplaint,
  ReopenedComplaint,
  SimilarComplaintPage,
  StaffActionResult,
  StaffComplaint,
  StaffComplaintItem,
  StaffComplaintPage,
  StaffComplaintUnits,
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
  notShown: { content: 'FILES', evidence: 'SOME' },
  earlierEvidence: [{ closedAt: time, files: [photo] }],
};
const ownPage: OwnComplaintPage = { items: [own], nextCursor: null };
const ownComplaint: OwnComplaint = {
  ...{ ...own, description: 'A pothole', evidence: [], filesUnavailable: false },
  ...{ version: 5, objectId: HOUSE, districtId: place.districtId },
  ...{ reopenUntil: time, canReopen: true, descriptionHidden: true },
  files: [{ ...photo, status: 'READY', isHidden: true }],
  earlierEvidence: [
    {
      ...{ closedAt: time, closingComment: 'Done', reopenedAt: time, reopenReason: 'Again' },
      files: [{ ...photo, isHidden: true }],
    },
  ],
};
const followed: FollowedComplaint = {
  ...{ id: COMPLAINT, status: 'REJECTED', category: base.category, createdAt: time },
  ...{ rejectedAt: time, timeZone: base.timeZone },
  reason: { name: { uk: 'Дублікат', en: 'Duplicate' } },
};
const reopened: ReopenedComplaint = { id: COMPLAINT, status: 'OPEN', version: 6 };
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

const unit = {
  id: '0d6f2f3e-52c5-5c0a-9d55-3f5a5b7a1c01',
  name: { uk: 'Дорожня служба', en: 'Road service' },
  active: true,
};
const staffItem: StaffComplaintItem = {
  ...{ ...base, ...place, object, unit, number: 100_001, version: 1 },
  ...{ isPriority: false, assigned: 'NONE', dueAt: time },
};
const staffPage: StaffComplaintPage = {
  ...{ items: [staffItem], nextCursor: null, unitsUnavailable: false },
};
const named = { uk: 'Назва', en: 'Name' };
const staffUnits: StaffComplaintUnits = {
  items: [{ ...unit, districtId: place.districtId }],
  categories: [{ id: unit.id, name: named, enabled: true }],
  districts: [{ id: place.districtId, name: named }],
};
const staffFile = { ...photo, id: FILE, status: 'READY' as const, isHidden: false };
const staffCard: StaffComplaint = {
  ...{ ...staffItem, objectId: HOUSE, description: 'A pothole', subscriberCount: 2 },
  ...{ moderationStatus: 'PENDING', moderationVersion: 0, canModerate: false },
  ...{ files: [staffFile], evidence: [], earlierEvidence: [] },
  log: [{ at: time, action: 'submit', actor: 'RESIDENT', toStatus: 'OPEN' }],
  actions: ['take', 'transfer', 'reject'],
  ...{ filesUnavailable: false, namesUnavailable: false, unitsUnavailable: false },
};
/** Not a real one: it has the parts of both endings, which the contract allows. */
const endedCard: StaffComplaint = {
  ...{ ...staffCard, status: 'CLOSED', closedAt: time, evidence: [staffFile], actions: [] },
  ...{ closingComment: 'Done', assignee: { isMe: false, name: 'Petro Koval' } },
  rejection: { reason: { code: 'SPAM', name: { uk: 'Спам', en: 'Spam' } }, comment: 'No' },
  earlierEvidence: [{ closedAt: time, closingComment: 'Done', files: [staffFile] }],
};
const waiting: ModerationPage = {
  items: [
    {
      ...{ ...base, object, number: 100_001, districtId: place.districtId },
      filesProcessing: false,
    },
  ],
  nextCursor: null,
};
const decision: ModerationResult = { id: COMPLAINT, moderationVersion: 1 };
const staffResult: StaffActionResult = { id: COMPLAINT, status: 'IN_PROGRESS', version: 2 };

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

/** Whatever is asked for in one of these states gets this answer. */
const REFUSALS: Record<string, UpstreamResponse> = {
  'the complaint has ended': reply(200, endedCard),
  'the daily limit is reached': problem(429, 'DAILY_LIMIT_REACHED', undefined, {
    'retry-after': '3600',
  }),
  'a file of the complaint is gone': problem(404, 'NOT_FOUND', {
    ...{ field: 'mediaIds[0]', reason: 'FILE_UNAVAILABLE' },
  }),
  'the complaint has changed': problem(409, 'VERSION_CONFLICT'),
  'the time for reopening has ended': problem(409, 'REOPEN_WINDOW_EXPIRED'),
  'a file of the resident is processing': problem(409, 'CONFLICT', {
    ...{ field: 'files', reason: 'FILE_PROCESSING' },
  }),
  'no unit handles the category in the district': problem(409, 'CONFLICT', {
    ...{ field: 'districtId', reason: 'NO_DEPARTMENT' },
  }),
  'a file of the evidence is gone': problem(404, 'NOT_FOUND', {
    ...{ field: 'evidenceMediaIds[0]', reason: 'FILE_UNAVAILABLE' },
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
  [`POST /complaints/${COMPLAINT}/reopen`]: reply(200, reopened),
  [`GET /me/followed-complaints/${COMPLAINT}`]: reply(200, followed),
  'GET /staff/moderation': reply(200, waiting),
  [`POST /staff/complaints/${COMPLAINT}/moderation`]: reply(200, decision),
  'GET /media': reply(200, files),
  'POST /media/uploads': reply(201, ticket),
  [`POST /media/${FILE}/complete`]: reply(200, item),
  [`GET /media/${FILE}`]: reply(200, item),
  [`DELETE /media/${FILE}`]: reply(204),
  'GET /staff/complaints': reply(200, staffPage),
  'GET /staff/complaints/units': reply(200, staffUnits),
  [`GET /staff/complaints/${COMPLAINT}`]: reply(200, staffCard),
  ...Object.fromEntries(
    ['take', 'release', 'transfer', 'reject', 'close'].map((action) => [
      `POST /staff/complaints/${COMPLAINT}/${action}`,
      reply(200, staffResult),
    ]),
  ),
  'GET /staff/media': reply(200, files),
  'POST /staff/media/uploads': reply(201, ticket),
  [`POST /staff/media/${FILE}/complete`]: reply(200, item),
  [`GET /staff/media/${FILE}`]: reply(200, item),
  [`DELETE /staff/media/${FILE}`]: reply(204),
};
export const COMPLAINT_STATES = [
  ...['complaints can be submitted', 'staff can work on a complaint'],
  ...Object.keys(REFUSALS),
];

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
