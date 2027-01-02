import { CITY_A } from '../fixtures/people.ts';
import type { Method } from '../fixtures/visitor.ts';

/** Transcribed from section 5.10 of the sign-in and 4.1 of the media, complaints, queue, moderation, admin categories and admin departments specifications, not from the code. */
export type Actor =
  'guest' | 'resident' | 'executor' | 'controller' | 'portalAdmin' | 'platformAdmin';
export type Target =
  | 'lower, own city'
  | 'lower, other city'
  | 'admin, own city'
  | 'platform admin'
  | 'self'
  | 'own file'
  | 'other file'
  | 'new complaint'
  | 'own complaint'
  | 'other complaint'
  | 'own closed complaint'
  | 'followed and rejected'
  | WorkTarget;
/** Complaints as the executor of the matrix sees them (stage1-queue 4.1). */
export type WorkTarget =
  | 'waiting work'
  | 'own work'
  | 'work of a colleague'
  | 'work of another unit'
  | 'work of another city'
  | 'unknown work';

/** `ok`: not refused for lack of permission. `TOKEN_INVALID`: only a challenge cookie opens it. */
export type Verdict = 'ok' | 401 | 403 | 404 | 'TOKEN_INVALID';
type Row = Record<Actor, Verdict>;

const everyone = (verdict: Verdict): Row => ({
  guest: verdict,
  resident: verdict,
  executor: verdict,
  controller: verdict,
  portalAdmin: verdict,
  platformAdmin: verdict,
});
const PUBLIC = { any: everyone('ok') };
const CHALLENGE = { any: everyone('TOKEN_INVALID') };
const RESIDENT = { any: { ...everyone(401), resident: 'ok' as const } };
const STAFF = { any: { ...everyone('ok'), guest: 401 as const, resident: 401 as const } };
const refused: Row = { ...everyone(403), guest: 401, resident: 401 };
const PLATFORM_ONLY: Row = { ...refused, platformAdmin: 'ok' };
const APPROVERS: Row = { ...PLATFORM_ONLY, portalAdmin: 'ok' };
/** Statistics: everyone who sees more than their own unit (stage2-city-statistics 4.1). */
const VIEWERS: Row = { ...APPROVERS, controller: 'ok' };
const ON_REQUEST = {
  'lower, own city': APPROVERS,
  'lower, other city': PLATFORM_ONLY,
  'admin, own city': PLATFORM_ONLY,
  'platform admin': PLATFORM_ONLY,
};
const ON_ACCOUNT = { ...ON_REQUEST, self: refused };

const EXECUTOR: Row = { ...refused, executor: 'ok' };
const OF_RESIDENT = {
  'own file': RESIDENT.any,
  'other file': { ...RESIDENT.any, resident: 404 as const },
};
const OF_STAFF = { 'own file': EXECUTOR, 'other file': { ...EXECUTOR, executor: 404 as const } };

const OF_AUTHOR = {
  'own complaint': RESIDENT.any,
  'other complaint': { ...RESIDENT.any, resident: 404 as const },
};
const READERS: Row = { ...STAFF.any };
const NOBODY: Row = { ...READERS, executor: 404, controller: 404, portalAdmin: 404 };
const NOT_FOUND: Row = { ...NOBODY, platformAdmin: 404 };
const OF_CARD = {
  ...{ 'waiting work': READERS, 'own work': READERS, 'work of a colleague': READERS },
  'work of another unit': { ...READERS, executor: 404 as const },
  ...{ 'work of another city': NOBODY, 'unknown work': NOT_FOUND },
};
const HIDDEN_FROM_EXECUTOR: Row = { ...refused, executor: 404 };
/** Take and resolve: executors only. */
const HIDDEN_WORK = {
  'work of another unit': HIDDEN_FROM_EXECUTOR,
  'work of another city': HIDDEN_FROM_EXECUTOR,
  'unknown work': HIDDEN_FROM_EXECUTOR,
};
/** Release, transfer and reject: also portal admins, in their whole city. */
const ADMIN: Row = { ...refused, portalAdmin: 'ok' };
const WITH_ADMIN: Row = { ...ADMIN, executor: 'ok' };
const HIDDEN_FROM_BOTH: Row = { ...HIDDEN_FROM_EXECUTOR, portalAdmin: 404 };
const HIDDEN_WORK_OF_CITY = {
  'work of another city': HIDDEN_FROM_BOTH,
  'unknown work': HIDDEN_FROM_BOTH,
};
const HIDDEN_FROM_EXECUTOR_ONLY: Row = { ...ADMIN, executor: 404 };
const OF_BOTH = {
  ...{ 'waiting work': WITH_ADMIN, 'own work': WITH_ADMIN, 'work of a colleague': ADMIN },
  ...{ 'work of another unit': HIDDEN_FROM_EXECUTOR_ONLY, ...HIDDEN_WORK_OF_CITY },
};
const OF_ANYBODY = { 'other complaint': RESIDENT.any };

/** Moderation: the portal admin in the own city, and nobody else. */
const ADMIN_OF_OTHER_CITY: Row = { ...refused, portalAdmin: 404 };
const OF_MODERATOR = {
  'waiting work': ADMIN,
  ...{ 'work of another city': ADMIN_OF_OTHER_CITY, 'unknown work': ADMIN_OF_OTHER_CITY },
};

export interface Operation {
  readonly method: Method;
  readonly path: string;
  readonly body?: object;
  /** The only status of an allowed call. */
  readonly success?: number;
  readonly rows: Partial<Record<Target | 'any', Row>>;
}
const op = (route: string, rows: Operation['rows'], body?: object, success?: number): Operation => {
  const [method = '', path = ''] = route.split(' ');
  return { method: method as Method, path, body, rows, success };
};
const LOCALE = { locale: 'uk' };

export const MATRIX: readonly Operation[] = [
  op('GET /cities', PUBLIC),
  op('GET /cities/{cityId}/districts', PUBLIC),
  op('GET /cities/{cityId}/units', PUBLIC),
  op('GET /cities/{cityId}/categories', PUBLIC),
  op('GET /cities/{cityId}/limits', PUBLIC, undefined, 200),
  op('GET /cities/{cityId}/rejection-reasons', PUBLIC, undefined, 200),
  op('GET /objects/search', PUBLIC),
  op('GET /objects/{id}', PUBLIC),
  op('GET /objects/{id}/segments', PUBLIC),
  op('GET /objects/{id}/nearby', PUBLIC),
  op('GET /objects/{id}/complaints', PUBLIC, undefined, 200),
  op('GET /auth/providers', PUBLIC),
  op('POST /auth/register', PUBLIC),
  op('POST /auth/email/confirm', PUBLIC),
  op('POST /auth/email/resend', PUBLIC),
  op('POST /auth/login', PUBLIC),
  op('POST /auth/password/forgot', PUBLIC),
  op('POST /auth/password/reset', PUBLIC),
  op('GET /auth/google', PUBLIC),
  op('GET /auth/google/callback', PUBLIC),
  op('POST /auth/diia', PUBLIC),
  op('POST /staff/access-requests', PUBLIC),
  op('POST /staff/auth/login', PUBLIC),
  op('POST /staff/auth/password/forgot', PUBLIC),
  op('POST /staff/auth/password/reset', PUBLIC),
  op('POST /staff/auth/2fa/setup', CHALLENGE),
  op('POST /staff/auth/2fa/confirm', CHALLENGE, { code: '123456' }),
  op('POST /staff/auth/2fa/recovery-codes/acknowledge', CHALLENGE),
  op('POST /staff/auth/2fa', CHALLENGE, { code: '123456' }),
  op('POST /auth/logout', RESIDENT),
  op('GET /me', RESIDENT),
  op('PATCH /me', RESIDENT, LOCALE),
  op('DELETE /me', RESIDENT),
  op('POST /staff/auth/logout', STAFF),
  op('GET /staff/me', STAFF),
  op('PATCH /staff/me', STAFF, LOCALE),
  op('GET /staff/access-requests', { any: APPROVERS }),
  op('GET /staff/accounts', { any: APPROVERS }),
  op('POST /staff/access-requests/{id}/decision', ON_REQUEST, { decision: 'APPROVE' }),
  op('POST /staff/accounts/{id}/block', ON_ACCOUNT),
  op('POST /staff/accounts/{id}/unblock', ON_ACCOUNT),
  op('PUT /staff/accounts/{id}/role', ON_ACCOUNT, {
    role: 'CONTROLLER',
    // A platform admin has no city, so the new role must name one.
    cityId: CITY_A,
  }),
  op('POST /staff/accounts/{id}/2fa-reset', ON_ACCOUNT),
  op('GET /complaints/{id}', { 'other complaint': everyone('ok') }, undefined, 200),
  op('POST /complaints', { 'new complaint': RESIDENT.any }, undefined, 201),
  op('GET /complaints/{id}/subscription', OF_ANYBODY, undefined, 200),
  op('PUT /complaints/{id}/subscription', OF_ANYBODY, undefined, 204),
  op('DELETE /complaints/{id}/subscription', OF_ANYBODY, undefined, 204),
  op('GET /me/complaints', RESIDENT, undefined, 200),
  op('GET /me/complaints/{id}', OF_AUTHOR, undefined, 200),
  op('GET /me/similar-complaints', RESIDENT, undefined, 200),
  op(
    'POST /complaints/{id}/reopen',
    { 'own closed complaint': RESIDENT.any, 'other complaint': OF_AUTHOR['other complaint'] },
    { version: 1, reason: 'It is back' },
    200,
  ),
  op(
    'GET /me/followed-complaints/{id}',
    { 'followed and rejected': RESIDENT.any, 'other complaint': OF_AUTHOR['other complaint'] },
    undefined,
    200,
  ),
  op('GET /staff/moderation', { any: ADMIN }, undefined, 200),
  op('POST /staff/complaints/{id}/moderation', OF_MODERATOR, { text: 'SHOW' }, 200),
  op('GET /staff/analytics/summary', { any: VIEWERS }, undefined, 200),
  op('GET /staff/complaints', STAFF, undefined, 200),
  op('GET /staff/complaints/units', STAFF, undefined, 200),
  op('GET /staff/complaints/{id}', OF_CARD, undefined, 200),
  op('POST /staff/complaints/{id}/take', { 'waiting work': EXECUTOR, ...HIDDEN_WORK }, {}, 200),
  op(
    'POST /staff/complaints/{id}/release',
    {
      ...{ 'own work': WITH_ADMIN, 'work of a colleague': ADMIN, ...HIDDEN_WORK_OF_CITY },
      'work of another unit': HIDDEN_FROM_EXECUTOR_ONLY,
    },
    { comment: 'Back to the queue' },
    200,
  ),
  op('POST /staff/complaints/{id}/transfer', OF_BOTH, { comment: 'For others' }, 200),
  op(
    'POST /staff/complaints/{id}/reject',
    OF_BOTH,
    { reason: 'DUPLICATE', comment: 'Known already' },
    200,
  ),
  op(
    'POST /staff/complaints/{id}/close',
    { 'own work': EXECUTOR, 'work of a colleague': refused, ...HIDDEN_WORK },
    {},
    200,
  ),
  op('GET /admin/cities', { any: PLATFORM_ONLY }, undefined, 200),
  op('POST /admin/cities', { any: PLATFORM_ONLY }, {}, 400),
  op('PUT /admin/cities/{cityId}', { any: PLATFORM_ONLY }, {}, 400),
  op('GET /admin/cities/{cityId}/map-update', { any: PLATFORM_ONLY }, undefined, 200),
  // The seeded city has no source, and the update does not exist: access was not refused.
  op('POST /admin/cities/{cityId}/map-update', { any: PLATFORM_ONLY }, {}, 409),
  op('POST /admin/cities/{cityId}/map-update/{updateId}/cancel', { any: PLATFORM_ONLY }, {}, 404),
  op('POST /admin/cities/{cityId}/map-update/{updateId}/publish', { any: PLATFORM_ONLY }, {}, 404),
  op(
    'GET /admin/cities/{cityId}/map-update/{updateId}/effects',
    { any: PLATFORM_ONLY },
    undefined,
    404,
  ),
  op('GET /admin/cities/{cityId}/boundary-draft', { any: PLATFORM_ONLY }, undefined, 200),
  // Without a version and a base.
  op(
    ...(['GET /admin/cities/{cityId}/boundary-draft/changes', { any: PLATFORM_ONLY }] as const),
    ...([undefined, 400] as const),
  ),
  ...(['GET', 'POST'] as const).map((method) =>
    op(
      `${method} /admin/cities/{cityId}/boundary-draft/publication`,
      { any: PLATFORM_ONLY },
      method === 'POST' ? {} : undefined,
      method === 'POST' ? 400 : 200,
    ),
  ),
  op('PUT /admin/cities/{cityId}/boundary-draft', { any: PLATFORM_ONLY }, {}, 400),
  op(
    'PUT /admin/cities/{cityId}/districts/{districtId}/follow-osm',
    { any: PLATFORM_ONLY },
    {},
    400,
  ),
  op('GET /admin/cities/{cityId}/categories', { any: PLATFORM_ONLY }, undefined, 200),
  op('POST /admin/cities/{cityId}/categories', { any: PLATFORM_ONLY }, {}, 400),
  op('GET /admin/cities/{cityId}/departments', { any: PLATFORM_ONLY }, undefined, 200),
  op('POST /admin/cities/{cityId}/departments', { any: PLATFORM_ONLY }, {}, 400),
  op('GET /admin/cities/{cityId}/routing-rules', { any: PLATFORM_ONLY }, undefined, 200),
  op('GET /admin/cities/{cityId}/units', { any: PLATFORM_ONLY }, undefined, 200),
  op('GET /admin/cities/{cityId}/settings', { any: PLATFORM_ONLY }, undefined, 200),
  op('PUT /admin/cities/{cityId}/settings', { any: PLATFORM_ONLY }, {}, 400),
  op('GET /admin/cities/{cityId}/rejection-reasons', { any: PLATFORM_ONLY }, undefined, 200),
  op('POST /admin/cities/{cityId}/rejection-reasons', { any: PLATFORM_ONLY }, {}, 400),
  op('PUT /admin/rejection-reasons/{id}', { any: PLATFORM_ONLY }, {}, 400),
  op('PUT /admin/units/{id}/overdue-threshold', { any: PLATFORM_ONLY }, {}, 400),
  op('PUT /admin/categories/{id}/routing-rules/{districtId}', { any: PLATFORM_ONLY }, {}, 400),
  // Without content or version nothing is changed: a 400 shows that access was not refused.
  op('PUT /admin/categories/{id}', { any: PLATFORM_ONLY }, {}, 400),
  op('DELETE /admin/categories/{id}', { any: PLATFORM_ONLY }, undefined, 400),
  op('PUT /admin/departments/{id}', { any: PLATFORM_ONLY }, {}, 400),
  op('DELETE /admin/departments/{id}', { any: PLATFORM_ONLY }, undefined, 400),
  op('GET /media', RESIDENT, undefined, 200),
  op('GET /staff/media', { any: EXECUTOR }, undefined, 200),
  op('POST /media/uploads', RESIDENT, { kind: 'PHOTO', size: 1000, cityId: CITY_A }),
  op('POST /media/{id}/complete', OF_RESIDENT),
  op('GET /media/{id}', OF_RESIDENT),
  op('DELETE /media/{id}', OF_RESIDENT),
  op('POST /staff/media/uploads', { any: EXECUTOR }, { kind: 'PHOTO', size: 1000 }),
  op('POST /staff/media/{id}/complete', OF_STAFF),
  op('GET /staff/media/{id}', OF_STAFF),
  op('DELETE /staff/media/{id}', OF_STAFF),
];
