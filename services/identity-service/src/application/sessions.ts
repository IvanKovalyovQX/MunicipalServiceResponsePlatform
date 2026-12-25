import type { AccountType } from '@msrp/contracts/internal';
import type { Actor } from '@msrp/service-kit';
import { and, eq, isNull } from 'drizzle-orm';
import { isSessionActive, SESSION_MS } from '../domain/session-policy.ts';
import type { Connection } from '../infrastructure/database.ts';
import { authChallenge, citizen, session } from '../infrastructure/schema.ts';
import { newToken, sha256 } from '../infrastructure/secrets.ts';
import type { Context } from './context.ts';
import { newId } from './ids.ts';
import { loadStaff } from './staff-records.ts';

/** Starts a session and returns the cookie value. Only its hash is stored. */
export async function createSession(
  tx: Connection,
  accountType: AccountType,
  accountId: string,
  now: Date,
): Promise<string> {
  const token = newToken();
  await tx.insert(session).values({
    id: newId(now),
    tokenHash: sha256(token),
    accountId,
    accountType,
    createdAt: now,
    lastSeenAt: now,
    expiresAt: new Date(now.getTime() + SESSION_MS[accountType]),
  });
  return token;
}

export async function revokeSessions(tx: Connection, accountId: string, now: Date) {
  await tx
    .update(session)
    .set({ revokedAt: now })
    .where(and(eq(session.accountId, accountId), isNull(session.revokedAt)));
}

export async function revokeSession(tx: Connection, sessionId: string, now: Date) {
  await tx
    .update(session)
    .set({ revokedAt: now })
    .where(and(eq(session.id, sessionId), isNull(session.revokedAt)));
}

/** Ends second-factor steps in progress, so that a changed account must start again. */
export async function endChallenges(tx: Connection, staffId: string, now: Date) {
  await tx
    .update(authChallenge)
    .set({ consumedAt: now })
    .where(and(eq(authChallenge.staffId, staffId), isNull(authChallenge.consumedAt)));
}

/** Who holds this session token now. Read on every protected request, never cached. */
export async function introspect(
  { db, clock }: Context,
  token: string,
  accountType: AccountType,
): Promise<Actor | null> {
  const now = clock.now();
  const [found] = await db
    .select()
    .from(session)
    .where(and(eq(session.tokenHash, sha256(token)), eq(session.accountType, accountType)));
  if (!found || !isSessionActive(found, now)) return null;
  const base = {
    accountId: found.accountId,
    sessionId: found.id,
    sessionStartedAt: found.createdAt.toISOString(),
  };

  let actor: Actor;
  if (accountType === 'STAFF') {
    const staff = await loadStaff(db, found.accountId);
    if (staff?.status !== 'ACTIVE') return null;
    const { role, cityId, unitIds, revision } = staff;
    actor = { ...base, type: 'STAFF', role, cityId, unitIds, revision };
  } else {
    const [resident] = await db
      .select({ verifiedAt: citizen.emailVerifiedAt })
      .from(citizen)
      .where(and(eq(citizen.id, found.accountId), isNull(citizen.deletedAt)));
    // Nobody signs in before confirming; this also ends sessions from before that rule (AUTH-02).
    if (!resident?.verifiedAt) return null;
    actor = { ...base, type: 'RESIDENT', emailConfirmed: true };
  }
  await db.update(session).set({ lastSeenAt: now }).where(eq(session.id, found.id));
  return actor;
}
