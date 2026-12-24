import type { Locale, Me, RegisterRequest } from '@msrp/contracts';
import { ProblemError, type ResidentActor } from '@msrp/service-kit';
import { and, eq, isNull } from 'drizzle-orm';
import { normalizeEmail } from '../domain/email.ts';
import { RESIDENT_PASSWORD_LINKS } from '../domain/one-time-link.ts';
import { checkPassword } from '../domain/password-policy.ts';
import { safeReturnPath } from '../domain/return-path.ts';
import { isRecentSignIn } from '../domain/session-policy.ts';
import { lockName, type Connection } from '../infrastructure/database.ts';
import { citizen, citizenIdentity, emailRequest, session } from '../infrastructure/schema.ts';
import { hashPassword, verifyPassword } from '../infrastructure/secrets.ts';
import type { Context, RequestInfo } from './context.ts';
import { cancelLinks, findLink, publish, requestEmail, useLink } from './email-requests.ts';
import { newId } from './ids.ts';
import { invalidCredentials, invalidFields, unauthenticated } from './problems.ts';
import { createSession, revokeSession, revokeSessions } from './sessions.ts';

export interface SignedIn<T> {
  readonly token: string;
  readonly me: T;
}

export function requireEmail(value: string): string {
  const email = normalizeEmail(value);
  if (!email) throw invalidFields([{ field: 'email', reason: 'INVALID' }]);
  return email;
}

export function requireGoodPassword({ commonPasswords }: Context, password: string): void {
  const reason = checkPassword(password, commonPasswords);
  if (!reason) return;
  const errors = [{ field: 'password', reason }];
  throw new ProblemError(
    422,
    'PASSWORD_REJECTED',
    'Choose another password',
    undefined,
    undefined,
    errors,
  );
}

type Citizen = typeof citizen.$inferSelect;

/** Lock order in every transaction: the address, the account row, then links and sessions. */
export class ResidentAccounts {
  constructor(private readonly context: Context) {}

  /** Always ends the same way: the owner of a known address gets an email instead (DF-08). */
  async register(body: RegisterRequest, info: RequestInfo): Promise<void> {
    const { db, clock, limiter } = this.context;
    const email = requireEmail(body.email);
    requireGoodPassword(this.context, body.password);
    await limiter.countEmailRequest('register', email, info.ip);
    const passwordHash = await hashPassword(body.password);
    const { locale } = body;
    const returnTo = safeReturnPath(body.returnTo);

    await db.transaction(async (tx) => {
      await lockName(tx, email);
      const now = clock.now();
      const existing = await this.byEmail(tx, email, true);
      if (existing?.emailVerifiedAt) {
        const to = { accountId: existing.id };
        const kind = 'account-exists';
        const language = existing.locale ?? locale;
        await requestEmail(tx, { kind, accountType: 'RESIDENT', to, locale: language }, info, now);
        return;
      }
      const id = existing?.id ?? newId(now);
      if (existing) {
        // DF-09: nobody has proved to own the address yet, so the newest registration counts.
        await revokeSessions(tx, id, now);
        await cancelLinks(tx, id, 'all', now);
        await tx.update(citizen).set({ passwordHash, locale }).where(eq(citizen.id, id));
      } else {
        await tx.insert(citizen).values({ id, email, passwordHash, locale, createdAt: now });
      }
      const to = { accountId: id };
      const kind = 'email-confirmation';
      await requestEmail(tx, { kind, accountType: 'RESIDENT', to, locale, returnTo }, info, now);
    });
  }

  async resendConfirmation(address: string, info: RequestInfo): Promise<void> {
    const { db, clock, limiter } = this.context;
    const email = requireEmail(address);
    await limiter.countEmailRequest('register', email, info.ip);
    await db.transaction(async (tx) => {
      await lockName(tx, email);
      const now = clock.now();
      const existing = await this.byEmail(tx, email);
      if (!existing?.locale || existing.emailVerifiedAt) return;
      const [last] = await tx
        .select({ returnTo: emailRequest.returnTo })
        .from(emailRequest)
        .where(
          and(
            eq(emailRequest.accountId, existing.id),
            eq(emailRequest.kind, 'email-confirmation'),
            isNull(emailRequest.cancelledAt),
          ),
        );
      await cancelLinks(tx, existing.id, ['email-confirmation'], now);
      await requestEmail(
        tx,
        {
          kind: 'email-confirmation',
          accountType: 'RESIDENT',
          to: { accountId: existing.id },
          locale: existing.locale,
          returnTo: last?.returnTo ?? null,
        },
        info,
        now,
      );
    });
  }

  /** DF-32: the link proves the address, the password proves who registered it. */
  async confirmEmail(token: string, password: string, info: RequestInfo): Promise<string> {
    const { db, clock, limiter } = this.context;
    const link = await findLink(this.context, db, token, ['email-confirmation']);
    const account = await this.byId(db, link.accountId);
    if (!account?.email) throw invalidCredentials();
    await limiter.startSignIn('RESIDENT', account.email, info.ip);
    if (!(await verifyPassword(password, account.passwordHash))) throw invalidCredentials();
    await limiter.finishSignIn('RESIDENT', account.email, info.ip);
    await db.transaction(async (tx) => {
      const current = await this.byId(tx, link.accountId, true);
      if (current?.passwordHash !== account.passwordHash) throw invalidCredentials();
      const { accountId } = await useLink(this.context, tx, token, ['email-confirmation']);
      await tx
        .update(citizen)
        .set({ emailVerifiedAt: clock.now() })
        .where(eq(citizen.id, accountId));
    });
    return safeReturnPath(link.returnTo);
  }

  async signIn(address: string, password: string, info: RequestInfo): Promise<SignedIn<Me>> {
    const { db, clock, limiter } = this.context;
    const email = requireEmail(address);
    await limiter.startSignIn('RESIDENT', email, info.ip);
    const account = await this.byEmail(db, email);
    const isRight = await verifyPassword(password, account?.passwordHash ?? null);
    // An unconfirmed address answers like a wrong password, and counts like one (DF-05).
    if (!isRight || !account?.emailVerifiedAt) throw invalidCredentials();
    await limiter.finishSignIn('RESIDENT', email, info.ip);
    return db.transaction(async (tx) => {
      // The password may have been changed while it was being checked.
      const current = await this.byId(tx, account.id, true);
      if (current?.passwordHash !== account.passwordHash) throw invalidCredentials();
      const token = await createSession(tx, 'RESIDENT', account.id, clock.now());
      return { token, me: this.toMe(current) };
    });
  }

  async signOut(actor: ResidentActor): Promise<void> {
    await revokeSession(this.context.db, actor.sessionId, this.context.clock.now());
  }

  async requestPasswordReset(address: string, info: RequestInfo): Promise<void> {
    const { db, clock, limiter } = this.context;
    const email = requireEmail(address);
    await limiter.countEmailRequest('recovery', email, info.ip);
    await db.transaction(async (tx) => {
      await lockName(tx, email);
      const now = clock.now();
      const account = await this.byEmail(tx, email);
      if (!account?.locale) return;
      const to = { accountId: account.id };
      const { locale } = account;
      await cancelLinks(tx, account.id, RESIDENT_PASSWORD_LINKS, now);
      const kind = 'password-reset';
      await requestEmail(tx, { kind, accountType: 'RESIDENT', to, locale }, info, now);
    });
  }

  async resetPassword(token: string, password: string): Promise<void> {
    const { db, clock } = this.context;
    // Checked before hashing, so that an invalid link costs nothing.
    const { accountId } = await findLink(this.context, db, token, RESIDENT_PASSWORD_LINKS);
    requireGoodPassword(this.context, password);
    const passwordHash = await hashPassword(password);
    await db.transaction(async (tx) => {
      const now = clock.now();
      const account = await this.byId(tx, accountId, true);
      await useLink(this.context, tx, token, RESIDENT_PASSWORD_LINKS);
      // Receiving the link proves that the address is theirs (DF-10).
      const emailVerifiedAt = account?.emailVerifiedAt ?? now;
      await tx
        .update(citizen)
        .set({ passwordHash, emailVerifiedAt })
        .where(eq(citizen.id, accountId));
      await revokeSessions(tx, accountId, now);
      await cancelLinks(tx, accountId, 'all', now);
    });
  }

  async me(actor: ResidentActor): Promise<Me> {
    const account = await this.byId(this.context.db, actor.accountId);
    if (!account) throw unauthenticated();
    return this.toMe(account);
  }

  async setLocale(actor: ResidentActor, locale: Locale): Promise<Me> {
    await this.context.db
      .update(citizen)
      .set({ locale })
      .where(and(eq(citizen.id, actor.accountId), isNull(citizen.deletedAt)));
    return this.me(actor);
  }

  /** PRV-07, DF-13. Only the ID and the deletion time remain. */
  async delete(actor: ResidentActor, info: RequestInfo): Promise<void> {
    const { db, clock, limiter } = this.context;
    if (!isRecentSignIn(new Date(actor.sessionStartedAt), clock.now())) {
      throw new ProblemError(403, 'REAUTH_REQUIRED', 'Sign in again to delete the account');
    }
    const account = await this.byId(db, actor.accountId);
    if (!account?.email) throw unauthenticated();
    const { email, id } = account;
    // First: if Redis is down, nothing has been deleted yet and the person can try again.
    await limiter.forgetResident(email);
    await db.transaction(async (tx) => {
      await lockName(tx, email);
      const now = clock.now();
      const current = await this.byId(tx, id, true);
      if (!current) throw unauthenticated();
      await tx.delete(session).where(eq(session.accountId, id));
      await tx.delete(citizenIdentity).where(eq(citizenIdentity.citizenId, id));
      await tx.delete(emailRequest).where(eq(emailRequest.accountId, id));
      const erased = {
        email: null,
        emailVerifiedAt: null,
        passwordHash: null,
        locale: null,
        createdAt: null,
      };
      await tx
        .update(citizen)
        .set({ ...erased, deletedAt: now })
        .where(eq(citizen.id, id));
      await publish(tx, { type: 'citizen.deleted.v1', data: { citizenId: id } }, info, now);
    });
  }

  private toMe({ id, email, emailVerifiedAt, locale }: Citizen): Me {
    return {
      id,
      email: email ?? '',
      emailConfirmed: emailVerifiedAt !== null,
      locale: locale ?? 'uk',
    };
  }

  private async byEmail(
    conn: Connection,
    email: string,
    lock = false,
  ): Promise<Citizen | undefined> {
    const query = conn.select().from(citizen).where(eq(citizen.email, email));
    return (await (lock ? query.for('update') : query))[0];
  }

  private async byId(conn: Connection, id: string, lock = false): Promise<Citizen | undefined> {
    const query = conn
      .select()
      .from(citizen)
      .where(and(eq(citizen.id, id), isNull(citizen.deletedAt)));
    return (await (lock ? query.for('update') : query))[0];
  }
}
