import type { Locale } from '@msrp/contracts';
import { eq } from 'drizzle-orm';
import { normalizeEmail } from '../domain/email.ts';
import { decideGoogleSignIn } from '../domain/google-linking.ts';
import { lockName } from '../infrastructure/database.ts';
import { citizen, citizenIdentity } from '../infrastructure/schema.ts';
import type { Context } from './context.ts';
import { cancelLinks } from './email-requests.ts';
import type { ExternalProfile } from './identity-provider.ts';
import { newId } from './ids.ts';
import { createSession, revokeSessions } from './sessions.ts';

const PROVIDER = 'google';

/** Signs in the owner of a Google profile (AUTH-06). Null: Google has not verified the address. */
export async function signInWithGoogle(
  { db, clock }: Context,
  profile: ExternalProfile,
  locale: Locale,
): Promise<string | null> {
  const email = normalizeEmail(profile.email);
  if (!email) return null;
  return db.transaction(async (tx) => {
    await lockName(tx, `${PROVIDER}:${profile.subject}`);
    await lockName(tx, email);
    const now = clock.now();
    const [linked] = await tx
      .select({ id: citizenIdentity.citizenId })
      .from(citizenIdentity)
      .innerJoin(citizen, eq(citizen.id, citizenIdentity.citizenId))
      .where(eq(citizenIdentity.subject, profile.subject))
      .for('update', { of: citizen });
    const [owner] = await tx.select().from(citizen).where(eq(citizen.email, email)).for('update');
    const decision = decideGoogleSignIn(profile, {
      linkedId: linked?.id ?? null,
      byEmail: owner ? { id: owner.id, confirmed: owner.emailVerifiedAt !== null } : null,
    });

    if (decision.action === 'REFUSE_UNVERIFIED') return null;
    if (decision.action === 'SIGN_IN') {
      return createSession(tx, 'RESIDENT', decision.citizenId, now);
    }
    const citizenId = decision.action === 'CREATE' ? newId(now) : decision.citizenId;
    if (decision.action === 'CREATE') {
      await tx
        .insert(citizen)
        .values({ id: citizenId, email, emailVerifiedAt: now, locale, createdAt: now });
    }
    if (decision.action === 'TAKE_OVER_UNCONFIRMED') {
      await revokeSessions(tx, citizenId, now);
      await cancelLinks(tx, citizenId, 'all', now);
      await tx
        .update(citizen)
        .set({ passwordHash: null, emailVerifiedAt: now })
        .where(eq(citizen.id, citizenId));
    }
    const { subject } = profile;
    await tx.insert(citizenIdentity).values({ provider: PROVIDER, subject, citizenId });
    return createSession(tx, 'RESIDENT', citizenId, now);
  });
}
