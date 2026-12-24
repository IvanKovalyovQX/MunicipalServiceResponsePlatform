import type { Locale } from '@msrp/contracts';
import type { Clock } from '@msrp/service-kit';
import { and, eq } from 'drizzle-orm';
import { MAX_NAME_LENGTH } from '../domain/access-request.ts';
import { normalizeEmail } from '../domain/email.ts';
import { checkPassword } from '../domain/password-policy.ts';
import { lockName, type Database } from '../infrastructure/database.ts';
import { staff, staffRole } from '../infrastructure/schema.ts';
import { hashPassword } from '../infrastructure/secrets.ts';
import { writeAudit } from './audit.ts';
import { newId } from './ids.ts';
import { clearTwoFactor, PLATFORM_ADMINS_LOCK } from './staff-administration.ts';
import { loadStaff, saveRole } from './staff-records.ts';

/** A reason to refuse a command, safe to print. */
export class CommandError extends Error {}

export interface NewPlatformAdmin {
  readonly email: string;
  readonly name: string;
  readonly locale: Locale;
  readonly password: string;
}

/** STF-08, DF-23: only for an installation without an active platform admin. */
export async function createFirstPlatformAdmin(
  db: Database,
  clock: Clock,
  commonPasswords: ReadonlySet<string>,
  input: NewPlatformAdmin,
): Promise<void> {
  const email = normalizeEmail(input.email);
  if (!email) throw new CommandError('The email address is not valid.');
  const name = input.name.trim();
  if (name === '' || [...name].length > MAX_NAME_LENGTH) {
    throw new CommandError(`The name must have 1 to ${MAX_NAME_LENGTH} characters.`);
  }
  const problem = checkPassword(input.password, commonPasswords);
  if (problem) throw new CommandError(`The password was refused: ${problem}.`);
  const passwordHash = await hashPassword(input.password);
  await db.transaction(async (tx) => {
    await lockName(tx, PLATFORM_ADMINS_LOCK);
    await lockName(tx, email);
    const active = await tx
      .select({ id: staff.id })
      .from(staff)
      .innerJoin(staffRole, eq(staffRole.staffId, staff.id))
      .where(and(eq(staffRole.role, 'PLATFORM_ADMIN'), eq(staff.status, 'ACTIVE')))
      .limit(1);
    if (active.length > 0) throw new CommandError('An active platform admin already exists.');
    const known = await tx.select({ id: staff.id }).from(staff).where(eq(staff.email, email));
    if (known.length > 0) throw new CommandError('This address already has a staff account.');
    const now = clock.now();
    const id = newId(now);
    const { locale } = input;
    const person = { id, email, name, locale, passwordHash, createdAt: now };
    await tx.insert(staff).values({ ...person, status: 'ACTIVE' });
    await saveRole(tx, id, { role: 'PLATFORM_ADMIN', cityId: null, unitIds: [] });
  });
}

/** DF-31: the way back in for a platform admin who lost the authenticator and the codes. */
export async function resetPlatformAdminTwoFactor(
  db: Database,
  clock: Clock,
  address: string,
): Promise<void> {
  const email = normalizeEmail(address);
  await db.transaction(async (tx) => {
    const [found] = email
      ? await tx.select({ id: staff.id }).from(staff).where(eq(staff.email, email))
      : [];
    const person = found && (await loadStaff(tx, found.id, true));
    if (person?.role !== 'PLATFORM_ADMIN') {
      throw new CommandError('There is no platform admin with this address.');
    }
    const now = clock.now();
    await clearTwoFactor(tx, person.id, now);
    await writeAudit(
      tx,
      {
        actorId: null,
        subjectType: 'STAFF',
        subjectId: person.id,
        action: 'RESET_2FA',
        old: { twoFactorEnabled: person.totpEnrolledAt !== null },
        new: { twoFactorEnabled: false },
      },
      now,
    );
  });
}
