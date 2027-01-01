import type { StaffAccount, StaffAccountPage, StaffRoleRequest } from '@msrp/contracts';
import { toApiPage, type PageRequest, type StaffActor } from '@msrp/service-kit';
import { and, asc, eq, gt, inArray, ne, sql } from 'drizzle-orm';
import { heldUnits, PORTAL_ADMIN_MANAGES, type Assignment } from '../domain/roles.ts';
import { lockName, type Transaction } from '../infrastructure/database.ts';
import { recoveryCode, staff, staffRole, type AuditAction } from '../infrastructure/schema.ts';
import { writeAudit } from './audit.ts';
import type { Context, RequestInfo } from './context.ts';
import { cancelLinks, publish } from './email-requests.ts';
import { conflict, forbidden, notFound } from './problems.ts';
import { endChallenges, revokeSessions } from './sessions.ts';
import { loadStaff, loadStaffList, saveRole, type StaffRecord } from './staff-records.ts';
import {
  readCityUnitsFor,
  requireApprover,
  requireAssignment,
  requireOpeningRight,
  requireScope,
  type CityUnits,
} from './staff-scope.ts';
import { toStaffAccounts } from './staff-views.ts';

/** Held while platform admins are counted, so that two blocks cannot remove the last one. */
export const PLATFORM_ADMINS_LOCK = 'platform-admins';

const scopeOf = ({ role, cityId, unitIds }: Assignment) => ({ role, cityId, unitIds });

/** Removes the authenticator and recovery codes. The next sign-in sets up new ones (DF-22). */
export async function clearTwoFactor(tx: Transaction, staffId: string, now: Date): Promise<void> {
  await tx
    .update(staff)
    .set({ totpSecret: null, totpKeyId: null, totpEnrolledAt: null, totpLastStep: null })
    .where(eq(staff.id, staffId));
  await tx.delete(recoveryCode).where(eq(recoveryCode.staffId, staffId));
  await endChallenges(tx, staffId, now);
  await revokeSessions(tx, staffId, now);
}

/**
 * STF-06: tells the other services the whole access after a change, in the same transaction.
 * The caller holds the lock of the staff row, so revisions grow in the order of the changes.
 */
async function announceAccess(
  tx: Transaction,
  staffId: string,
  info: RequestInfo,
  now: Date,
): Promise<void> {
  await tx
    .update(staff)
    .set({ revision: sql`${staff.revision} + 1` })
    .where(eq(staff.id, staffId));
  const person = await loadStaff(tx, staffId);
  if (!person) throw notFound();
  const { revision, status, role, cityId, unitIds } = person;
  const data = { staffId, revision, active: status === 'ACTIVE', role, cityId, unitIds };
  await publish(tx, { type: 'staff.access-changed.v1', data }, info, now);
}

interface Change {
  readonly action: AuditAction;
  readonly old: Record<string, unknown>;
  readonly new: Record<string, unknown>;
}

/** Blocking, roles and 2FA reset (D-04). Every refusal happens before anything is written. */
export class StaffAdministration {
  constructor(private readonly context: Context) {}

  async list(actor: StaffActor, { afterId, limit }: PageRequest): Promise<StaffAccountPage> {
    const { db } = this.context;
    const approver = await requireApprover(db, actor);
    const scope =
      approver.role === 'PLATFORM_ADMIN' || !approver.cityId
        ? undefined
        : and(
            eq(staffRole.cityId, approver.cityId),
            inArray(staffRole.role, [...PORTAL_ADMIN_MANAGES]),
          );
    const rows = await db
      .selectDistinct({ id: staffRole.staffId })
      .from(staffRole)
      .where(and(scope, afterId ? gt(staffRole.staffId, afterId) : undefined))
      .orderBy(asc(staffRole.staffId))
      .limit(limit + 1);
    const page = toApiPage(rows, limit);
    const people = await loadStaffList(
      db,
      page.items.map(({ id }) => id),
    );
    return { ...page, items: await toStaffAccounts(this.context, people) };
  }

  block(actor: StaffActor, staffId: string, info: RequestInfo): Promise<StaffAccount> {
    return this.change(actor, staffId, async (tx, target, now) => {
      if (target.status === 'BLOCKED') throw conflict('Already blocked');
      await this.keepOnePlatformAdmin(tx, target);
      await tx.update(staff).set({ status: 'BLOCKED' }).where(eq(staff.id, staffId));
      await revokeSessions(tx, staffId, now);
      await endChallenges(tx, staffId, now);
      await cancelLinks(tx, staffId, 'all', now);
      await publish(tx, { type: 'staff.blocked.v1', data: { staffId } }, info, now);
      await announceAccess(tx, staffId, info, now);
      return { action: 'BLOCK', old: { status: 'ACTIVE' }, new: { status: 'BLOCKED' } };
    });
  }

  unblock(actor: StaffActor, staffId: string, info: RequestInfo): Promise<StaffAccount> {
    return this.change(actor, staffId, async (tx, target, now) => {
      if (target.status === 'ACTIVE') throw conflict('Not blocked');
      await tx.update(staff).set({ status: 'ACTIVE' }).where(eq(staff.id, staffId));
      await announceAccess(tx, staffId, info, now);
      return { action: 'UNBLOCK', old: { status: 'BLOCKED' }, new: { status: 'ACTIVE' } };
    });
  }

  resetTwoFactor(actor: StaffActor, staffId: string): Promise<StaffAccount> {
    return this.change(actor, staffId, async (tx, target, now) => {
      await clearTwoFactor(tx, staffId, now);
      const old = { twoFactorEnabled: target.totpEnrolledAt !== null };
      return { action: 'RESET_2FA', old, new: { twoFactorEnabled: false } };
    });
  }

  async changeRole(
    actor: StaffActor,
    staffId: string,
    body: StaffRoleRequest,
    info: RequestInfo,
  ): Promise<StaffAccount> {
    const { db } = this.context;
    // Permission comes first, so that a refused caller learns nothing about cities or units.
    const current = await this.authorize(db, actor, staffId);
    const { role } = body;
    const cityId = body.cityId ?? current.target.cityId;
    requireScope(current.approver, { role, cityId });
    const cityUnits = await readCityUnitsFor(current.approver, this.context, { role, cityId });
    const check = (target: StaffRecord) => {
      const wanted = { role, cityId, unitIds: body.unitIds ?? target.unitIds };
      return requireAssignment(wanted, cityUnits, heldUnits(target, cityId));
    };
    check(current.target);

    const apply = async (
      tx: Transaction,
      target: StaffRecord,
      now: Date,
      approver: StaffRecord,
    ): Promise<Change> => {
      // Again with the locked row: a unit that was removed meanwhile is no longer held (DF-12).
      const assignment = check(target);
      requireScope(approver, assignment);
      requireOpeningRight(approver, cityUnits);
      if (assignment.role !== 'PLATFORM_ADMIN') await this.keepOnePlatformAdmin(tx, target);
      await saveRole(tx, staffId, assignment);
      await announceAccess(tx, staffId, info, now);
      return { action: 'CHANGE_ROLE', old: scopeOf(target), new: scopeOf(assignment) };
    };
    return this.change(actor, staffId, apply, cityUnits);
  }

  private async change(
    actor: StaffActor,
    staffId: string,
    apply: (
      tx: Transaction,
      target: StaffRecord,
      now: Date,
      approver: StaffRecord,
    ) => Promise<Change>,
    read?: CityUnits,
  ): Promise<StaffAccount> {
    const { db, clock } = this.context;
    const changed = await db.transaction(async (tx) => {
      await lockName(tx, PLATFORM_ADMINS_LOCK);
      const now = clock.now();
      const { approver, target } = await this.authorize(tx, actor, staffId, true);
      const entry = await apply(tx, target, now, approver);
      const subject = { subjectType: 'STAFF', subjectId: staffId } as const;
      await writeAudit(tx, { actorId: approver.id, ...subject, ...entry }, now);
      return loadStaff(tx, staffId);
    });
    const [account] = await toStaffAccounts(this.context, changed ? [changed] : [], read);
    if (!account) throw notFound();
    return account;
  }

  private async authorize(
    conn: Transaction | Context['db'],
    actor: StaffActor,
    staffId: string,
    lock = false,
  ) {
    const approver = await requireApprover(conn, actor);
    if (approver.id === staffId) throw forbidden();
    const target = await loadStaff(conn, staffId, lock);
    if (!target) throw notFound();
    requireScope(approver, target);
    return { approver, target };
  }

  /** STF-08, D-04. The caller holds `PLATFORM_ADMINS_LOCK`. */
  private async keepOnePlatformAdmin(tx: Transaction, target: StaffRecord): Promise<void> {
    if (target.role !== 'PLATFORM_ADMIN' || target.status !== 'ACTIVE') return;
    const others = await tx
      .select({ id: staff.id })
      .from(staff)
      .innerJoin(staffRole, eq(staffRole.staffId, staff.id))
      .where(
        and(
          eq(staffRole.role, 'PLATFORM_ADMIN'),
          eq(staff.status, 'ACTIVE'),
          ne(staff.id, target.id),
        ),
      )
      .limit(1);
    if (others.length === 0) throw conflict('The last platform admin must stay active');
  }
}
