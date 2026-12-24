/**
 * How the gateway treats a route. The session kinds are checked with identity-service on every
 * request; `public`, `challenge` and `oauth` routes are authorised by identity-service itself.
 */
export type Access = 'public' | 'oauth' | 'challenge' | 'resident' | 'staff';

/** Every identity route, listed explicitly: an unlisted one is not reachable from outside. */
export const IDENTITY_ROUTES: Readonly<Record<string, Access>> = {
  'GET /cities/:cityId/units': 'public',
  'GET /auth/providers': 'public',
  'POST /auth/register': 'public',
  'POST /auth/email/confirm': 'public',
  'POST /auth/email/resend': 'public',
  'POST /auth/login': 'public',
  'POST /auth/logout': 'resident',
  'POST /auth/password/forgot': 'public',
  'POST /auth/password/reset': 'public',
  'GET /auth/google': 'public',
  'GET /auth/google/callback': 'oauth',
  'POST /auth/diia': 'public',
  'GET /me': 'resident',
  'PATCH /me': 'resident',
  'DELETE /me': 'resident',
  'POST /staff/access-requests': 'public',
  'GET /staff/access-requests': 'staff',
  'POST /staff/access-requests/:id/decision': 'staff',
  'POST /staff/auth/login': 'public',
  'POST /staff/auth/2fa/setup': 'challenge',
  'POST /staff/auth/2fa/confirm': 'challenge',
  'POST /staff/auth/2fa/recovery-codes/acknowledge': 'challenge',
  'POST /staff/auth/2fa': 'challenge',
  'POST /staff/auth/logout': 'staff',
  'POST /staff/auth/password/forgot': 'public',
  'POST /staff/auth/password/reset': 'public',
  'GET /staff/me': 'staff',
  'PATCH /staff/me': 'staff',
  'GET /staff/accounts': 'staff',
  'POST /staff/accounts/:id/block': 'staff',
  'POST /staff/accounts/:id/unblock': 'staff',
  'PUT /staff/accounts/:id/role': 'staff',
  'POST /staff/accounts/:id/2fa-reset': 'staff',
};

export const IDENTITY_PATHS = [
  ...new Set(Object.keys(IDENTITY_ROUTES).map((route) => route.split(' ')[1] ?? '')),
];
