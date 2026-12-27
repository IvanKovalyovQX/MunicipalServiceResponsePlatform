import type { Locale, SecondFactorRequest, StaffLoginResult, StaffMe } from '@msrp/contracts';
import { ProblemError, type StaffActor } from '@msrp/service-kit';
import { and, eq, isNull, lt, or, sql } from 'drizzle-orm';
import {
  CHALLENGE_MS,
  isChallengeOpen,
  MAX_CODE_ATTEMPTS,
  type ChallengeKind,
} from '../domain/challenge.ts';
import { FIRST_PASSWORD_HOURS, STAFF_PASSWORD_LINKS } from '../domain/one-time-link.ts';
import { lockName, type Transaction } from '../infrastructure/database.ts';
import { authChallenge, recoveryCode, staff } from '../infrastructure/schema.ts';
import { hashPassword, newToken, sha256, verifyPassword } from '../infrastructure/secrets.ts';
import {
  hashRecoveryCode,
  matchTotpStep,
  newRecoveryCodes,
  newTotpSecret,
  otpauthUri,
} from '../infrastructure/totp.ts';
import type { Context, RequestInfo } from './context.ts';
import { cancelLinks, findLink, requestEmail, useLink } from './email-requests.ts';
import { newId } from './ids.ts';
import { invalidCredentials, invalidFields, invalidToken, unauthenticated } from './problems.ts';
import { requireEmail, requireGoodPassword, type SignedIn } from './resident-accounts.ts';
import { createSession, endChallenges, revokeSession, revokeSessions } from './sessions.ts';
import { loadStaff, type StaffRecord } from './staff-records.ts';
import { toStaffMe } from './staff-views.ts';

type Challenge = typeof authChallenge.$inferSelect;

/** Staff sign-in: a password never opens a session, only the step after it (STF-04). */
export class StaffSignIn {
  constructor(private readonly context: Context) {}

  async start(
    address: string,
    password: string,
    info: RequestInfo,
  ): Promise<{ token: string; result: StaffLoginResult }> {
    const { db, clock, limiter } = this.context;
    const email = requireEmail(address);
    await limiter.startSignIn('STAFF', email, info.ip);
    const [person] = await db.select().from(staff).where(eq(staff.email, email));
    const isRight = await verifyPassword(password, person?.passwordHash ?? null);
    if (!isRight || person?.status !== 'ACTIVE') throw invalidCredentials();
    // Not a success yet: earlier failures keep counting until the second factor is right.
    await limiter.releaseSignIn('STAFF', email, info.ip);

    const kind: ChallengeKind = person.totpEnrolledAt ? 'VERIFY' : 'SETUP';
    const now = clock.now();
    const token = newToken();
    await db.transaction(async (tx) => {
      const [current] = await tx.select().from(staff).where(eq(staff.id, person.id)).for('update');
      // The password was replaced or the person was blocked while the password was being checked.
      if (current?.passwordHash !== person.passwordHash || current?.status !== 'ACTIVE') {
        throw invalidCredentials();
      }
      await tx.insert(authChallenge).values({
        id: newId(now),
        tokenHash: sha256(token),
        staffId: person.id,
        kind,
        expiresAt: new Date(now.getTime() + CHALLENGE_MS),
      });
    });
    return { token, result: { next: kind } };
  }

  /** A new key each time. Any other setup in progress ends, so that keys cannot be mixed up. */
  async setUp(token: string): Promise<{ secret: string; otpauthUri: string }> {
    const { db, cipher } = this.context;
    return db.transaction(async (tx) => {
      const { challenge, person } = await this.open(tx, token, ['SETUP', 'SETUP_CONFIRMED']);
      const secret = newTotpSecret();
      await endChallenges(tx, person.id, this.context.clock.now());
      await tx
        .update(authChallenge)
        .set({ kind: 'SETUP', consumedAt: null })
        .where(eq(authChallenge.id, challenge.id));
      await tx.delete(recoveryCode).where(eq(recoveryCode.staffId, person.id));
      await tx
        .update(staff)
        .set({
          totpSecret: cipher.encrypt(secret, person.id),
          totpKeyId: cipher.keyId,
          totpLastStep: null,
        })
        .where(eq(staff.id, person.id));
      return { secret, otpauthUri: otpauthUri(secret, person.email) };
    });
  }

  /** The first right code. The codes are shown now, but 2FA counts only once they are saved. */
  async confirmSetUp(token: string, code: string, info: RequestInfo): Promise<string[]> {
    const { db, limiter } = this.context;
    const { person } = await this.attempt(token, 'SETUP', info);
    const step = this.matchStep(person, code);
    if (step === null) throw invalidCredentials();
    await limiter.releaseSignIn('STAFF', person.email, info.ip);
    return db.transaction(async (tx) => {
      const current = await this.open(tx, token, ['SETUP']);
      // The key was replaced while the code was being checked.
      if (current.person.totpSecret !== person.totpSecret) throw invalidToken();
      const codes = newRecoveryCodes();
      await tx.delete(recoveryCode).where(eq(recoveryCode.staffId, person.id));
      await tx
        .insert(recoveryCode)
        .values(codes.map((value) => ({ staffId: person.id, codeHash: hashRecoveryCode(value) })));
      await tx.update(staff).set({ totpLastStep: step }).where(eq(staff.id, person.id));
      await tx
        .update(authChallenge)
        .set({ kind: 'SETUP_CONFIRMED' })
        .where(eq(authChallenge.id, current.challenge.id));
      return codes;
    });
  }

  async acknowledgeCodes(token: string, info: RequestInfo): Promise<SignedIn<StaffMe>> {
    const { db, clock, limiter } = this.context;
    const { person } = await this.open(db, token, ['SETUP_CONFIRMED']);
    await limiter.finishSignIn('STAFF', person.email, info.ip);
    return this.finish(token, 'SETUP_CONFIRMED', async (tx, { id }) => {
      await tx.update(staff).set({ totpEnrolledAt: clock.now() }).where(eq(staff.id, id));
    });
  }

  async verify(
    token: string,
    { code, recoveryCode: recovery }: SecondFactorRequest,
    info: RequestInfo,
  ): Promise<SignedIn<StaffMe>> {
    const { limiter } = this.context;
    if ((code === undefined) === (recovery === undefined)) {
      throw invalidFields([{ field: 'code', reason: 'REQUIRED' }]);
    }
    const { person } = await this.attempt(token, 'VERIFY', info);
    const isUsed =
      code === undefined
        ? await this.useRecoveryCode(person.id, recovery ?? '')
        : await this.useTotp(person, code);
    if (!isUsed) throw invalidCredentials();
    await limiter.finishSignIn('STAFF', person.email, info.ip);
    return this.finish(token, 'VERIFY');
  }

  async signOut(actor: StaffActor): Promise<void> {
    await revokeSession(this.context.db, actor.sessionId, this.context.clock.now());
  }

  async requestPasswordReset(address: string, info: RequestInfo): Promise<void> {
    const { db, clock, limiter } = this.context;
    const email = requireEmail(address);
    await limiter.countEmailRequest('staff-recovery', email, info.ip);
    await db.transaction(async (tx) => {
      await lockName(tx, email);
      const now = clock.now();
      // Locked: a block at the same moment must cancel this link too (D-04).
      const [person] = await tx.select().from(staff).where(eq(staff.email, email)).for('update');
      if (person?.status !== 'ACTIVE') return;
      await cancelLinks(tx, person.id, STAFF_PASSWORD_LINKS, now);
      await requestEmail(
        tx,
        {
          kind: 'staff-password-reset',
          accountType: 'STAFF',
          to: { accountId: person.id },
          locale: person.locale,
          ...(person.passwordHash === null ? { linkHours: FIRST_PASSWORD_HOURS } : {}),
        },
        info,
        now,
      );
    });
  }

  /** For the first password and for recovery. 2FA is not touched (AC-53). */
  async resetPassword(token: string, password: string): Promise<void> {
    const { db, clock } = this.context;
    const { accountId } = await findLink(this.context, db, token, STAFF_PASSWORD_LINKS);
    requireGoodPassword(this.context, password);
    const passwordHash = await hashPassword(password);
    await db.transaction(async (tx) => {
      const now = clock.now();
      const [person] = await tx.select().from(staff).where(eq(staff.id, accountId)).for('update');
      if (person?.status !== 'ACTIVE') throw invalidToken();
      await useLink(this.context, tx, token, STAFF_PASSWORD_LINKS);
      await tx.update(staff).set({ passwordHash }).where(eq(staff.id, accountId));
      await revokeSessions(tx, accountId, now);
      await endChallenges(tx, accountId, now);
      await cancelLinks(tx, accountId, 'all', now);
    });
  }

  async me(actor: StaffActor): Promise<StaffMe> {
    const person = await loadStaff(this.context.db, actor.accountId);
    if (!person) throw unauthenticated();
    return toStaffMe(this.context, person, new Date(actor.sessionStartedAt));
  }

  async setLocale(actor: StaffActor, locale: Locale): Promise<StaffMe> {
    await this.context.db.update(staff).set({ locale }).where(eq(staff.id, actor.accountId));
    return this.me(actor);
  }

  /** Counts one code attempt before the code is checked, so parallel guesses all count. */
  private async attempt(token: string, kind: ChallengeKind, info: RequestInfo) {
    const { db, clock, limiter } = this.context;
    const opened = await this.open(db, token, [kind]);
    const { challenge, person } = opened;
    const counted = await db
      .update(authChallenge)
      .set({ attempts: sql`${authChallenge.attempts} + 1` })
      .where(and(eq(authChallenge.id, challenge.id), lt(authChallenge.attempts, MAX_CODE_ATTEMPTS)))
      .returning({ id: authChallenge.id });
    await limiter.startSignIn('STAFF', person.email, info.ip);
    if (counted.length === 0) {
      const left = challenge.expiresAt.getTime() - clock.now().getTime();
      const retryAfter = Math.max(1, Math.ceil(left / 1000));
      throw new ProblemError(429, 'RATE_LIMITED', 'Too many attempts', undefined, retryAfter);
    }
    return opened;
  }

  private async open(
    conn: Transaction | Context['db'],
    token: string,
    kinds: readonly ChallengeKind[],
  ): Promise<{ challenge: Challenge; person: StaffRecord }> {
    const read = () =>
      conn
        .select()
        .from(authChallenge)
        .where(eq(authChallenge.tokenHash, sha256(token)));
    const isTransaction = conn !== this.context.db;
    let [challenge] = await read();
    const person = challenge && (await loadStaff(conn, challenge.staffId, isTransaction));
    // The person is locked first, as everywhere else, and then the step is read again.
    if (isTransaction) [challenge] = await read().for('update');
    if (!challenge || !isChallengeOpen(challenge, kinds, this.context.clock.now())) {
      throw invalidToken();
    }
    const isSetUp = challenge.kind !== 'VERIFY';
    // An enrolled account cannot be set up again with the password alone.
    if (person?.status !== 'ACTIVE' || isSetUp === (person.totpEnrolledAt !== null)) {
      throw invalidToken();
    }
    return { challenge, person };
  }

  private async finish(
    token: string,
    kind: ChallengeKind,
    apply?: (tx: Transaction, person: StaffRecord) => Promise<void>,
  ): Promise<SignedIn<StaffMe>> {
    const { db, clock } = this.context;
    const signedIn = await db.transaction(async (tx) => {
      const { person } = await this.open(tx, token, [kind]);
      await apply?.(tx, person);
      const now = clock.now();
      await endChallenges(tx, person.id, now);
      return { token: await createSession(tx, 'STAFF', person.id, now), person, now };
    });
    const { person, now } = signedIn;
    return { token: signedIn.token, me: await toStaffMe(this.context, person, now) };
  }

  private matchStep(person: StaffRecord, code: string): number | null {
    const { totpSecret, totpKeyId, id } = person;
    if (!totpSecret || !totpKeyId) return null;
    const secret = this.openSecret(totpSecret, totpKeyId, id);
    return secret === null ? null : matchTotpStep(secret, code, this.context.clock.now());
  }

  /** After the loss of the key no code is right. Recovery codes and a 2FA reset still work. */
  private openSecret(stored: string, keyId: string, staffId: string): string | null {
    try {
      return this.context.cipher.decrypt(stored, keyId, staffId);
    } catch {
      const error = 'a stored 2FA secret does not open with TOTP_ENCRYPTION_KEY';
      console.error(JSON.stringify({ service: 'identity-service', level: 'error', error }));
      return null;
    }
  }

  /** The update itself decides, so one code cannot be used twice in parallel (AC-47). */
  private async useTotp(person: StaffRecord, code: string): Promise<boolean> {
    const step = this.matchStep(person, code);
    if (step === null) return false;
    const updated = await this.context.db
      .update(staff)
      .set({ totpLastStep: step })
      .where(
        and(eq(staff.id, person.id), or(isNull(staff.totpLastStep), lt(staff.totpLastStep, step))),
      )
      .returning({ id: staff.id });
    return updated.length === 1;
  }

  private async useRecoveryCode(staffId: string, code: string): Promise<boolean> {
    const used = await this.context.db
      .update(recoveryCode)
      .set({ usedAt: this.context.clock.now() })
      .where(
        and(
          eq(recoveryCode.staffId, staffId),
          eq(recoveryCode.codeHash, hashRecoveryCode(code)),
          isNull(recoveryCode.usedAt),
        ),
      )
      .returning({ staffId: recoveryCode.staffId });
    return used.length === 1;
  }
}
