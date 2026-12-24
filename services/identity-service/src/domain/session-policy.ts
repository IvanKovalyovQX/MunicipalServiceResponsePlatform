import type { AccountType } from '@msrp/contracts/internal';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** DF-03 */
export const SESSION_MS = { RESIDENT: 30 * 24 * HOUR, STAFF: 12 * HOUR } as const;
export const STAFF_IDLE_MS = 30 * MINUTE;
/** DF-13: how fresh the sign-in must be to delete the account. */
export const RECENT_SIGN_IN_MS = 10 * MINUTE;

export interface SessionTimes {
  readonly accountType: AccountType;
  readonly lastSeenAt: Date;
  readonly expiresAt: Date;
  readonly revokedAt: Date | null;
}

export function isSessionActive(session: SessionTimes, now: Date): boolean {
  if (session.revokedAt !== null || now >= session.expiresAt) return false;
  return (
    session.accountType === 'RESIDENT' ||
    now.getTime() - session.lastSeenAt.getTime() < STAFF_IDLE_MS
  );
}

/** What is left of a staff session right after a request at `now` (DF-33). */
export function staffSessionLeft(startedAt: Date, now: Date) {
  const left = startedAt.getTime() + SESSION_MS.STAFF - now.getTime();
  return {
    idleSeconds: STAFF_IDLE_MS / 1000,
    endsInSeconds: Math.max(0, Math.floor(left / 1000)),
  };
}

export function isRecentSignIn(startedAt: Date, now: Date): boolean {
  return now.getTime() - startedAt.getTime() < RECENT_SIGN_IN_MS;
}
