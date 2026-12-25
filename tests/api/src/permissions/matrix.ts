import { CITY_A } from '../fixtures/people.ts';
import type { Method } from '../fixtures/visitor.ts';

/** Transcribed from section 5.10 of the sign-in and 4.1 of the media specification, not from the code. */
export type Actor =
  'guest' | 'resident' | 'executor' | 'controller' | 'portalAdmin' | 'platformAdmin';
export type Target =
  | 'lower, own city'
  | 'lower, other city'
  | 'admin, own city'
  | 'platform admin'
  | 'self'
  | 'own file'
  | 'other file';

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

export interface Operation {
  readonly method: Method;
  readonly path: string;
  readonly body?: object;
  readonly rows: Partial<Record<Target | 'any', Row>>;
}
const op = (route: string, rows: Operation['rows'], body?: object): Operation => {
  const [method = '', path = ''] = route.split(' ');
  return { method: method as Method, path, body, rows };
};
const LOCALE = { locale: 'uk' };

export const MATRIX: readonly Operation[] = [
  op('GET /cities', PUBLIC),
  op('GET /cities/{cityId}/districts', PUBLIC),
  op('GET /cities/{cityId}/units', PUBLIC),
  op('GET /cities/{cityId}/categories', PUBLIC),
  op('GET /objects/search', PUBLIC),
  op('GET /objects/{id}', PUBLIC),
  op('GET /objects/{id}/segments', PUBLIC),
  op('GET /objects/{id}/nearby', PUBLIC),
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
  op('POST /media/uploads', RESIDENT, { kind: 'PHOTO', size: 1000, cityId: CITY_A }),
  op('POST /media/{id}/complete', OF_RESIDENT),
  op('GET /media/{id}', OF_RESIDENT),
  op('DELETE /media/{id}', OF_RESIDENT),
  op('POST /staff/media/uploads', { any: EXECUTOR }, { kind: 'PHOTO', size: 1000 }),
  op('POST /staff/media/{id}/complete', OF_STAFF),
  op('GET /staff/media/{id}', OF_STAFF),
  op('DELETE /staff/media/{id}', OF_STAFF),
];
