import type {
  AccessDecisionRequest,
  AccessRequest,
  AccessRequestPage,
  AccessRequestStatus,
  CreateAccessRequest,
} from '@msrp/contracts';
import { toApiPage, type PageRequest, type StaffActor } from '@msrp/service-kit';
import { and, asc, eq, gt, inArray } from 'drizzle-orm';
import { checkAccessRequest } from '../domain/access-request.ts';
import { PORTAL_ADMIN_MANAGES, type Assignment } from '../domain/roles.ts';
import { lockName, type Transaction } from '../infrastructure/database.ts';
import { accessRequest, staff } from '../infrastructure/schema.ts';
import { writeAudit } from './audit.ts';
import type { Context, RequestInfo } from './context.ts';
import { insertEmailRequest, publish, requestEmail } from './email-requests.ts';
import { newId } from './ids.ts';
import { conflict, invalidFields, notFound } from './problems.ts';
import { saveRole } from './staff-records.ts';
import {
  readCityUnits,
  readCityUnitsFor,
  requireApprover,
  requireAssignment,
  requireOpeningRight,
  requireScope,
  type CityUnits,
} from './staff-scope.ts';
import { describeScopes } from './staff-views.ts';

type RequestRow = typeof accessRequest.$inferSelect;

interface Decision {
  readonly decidedBy: string;
  readonly decidedAt: Date;
}

const PENDING: AccessRequestStatus = 'PENDING';
const alreadyDecided = () => conflict('This request is already decided');
const scopeOf = ({ role, cityId, unitIds }: Assignment) => ({ role, cityId, unitIds });

export class AccessRequests {
  constructor(private readonly context: Context) {}

  /** STF-01. The answer is the same whether or not the address is known (DF-08, DF-17). */
  async create(body: CreateAccessRequest, info: RequestInfo): Promise<void> {
    const { db, clock, geo, limiter } = this.context;
    const fields = checkAccessRequest({ ...body, unitIds: body.unitIds ?? [] });
    if (!('email' in fields)) throw invalidFields(fields);
    const { name, email, role } = fields;
    const { cityId, locale } = body;
    await limiter.countEmailRequest('access-request', email, info.ip);
    if (role === 'PLATFORM_ADMIN' && !(await geo.city(cityId))) {
      throw invalidFields([{ field: 'cityId', reason: 'INVALID' }]);
    }
    const wanted = { role, cityId, unitIds: fields.unitIds };
    const { unitIds } = requireAssignment(wanted, await readCityUnits(this.context, wanted));

    await db.transaction(async (tx) => {
      await lockName(tx, email);
      const now = clock.now();
      const accountType = 'STAFF';
      const [known] = await tx.select().from(staff).where(eq(staff.email, email));
      if (known) {
        const to = { accountId: known.id };
        const kind = 'staff-account-exists';
        await requestEmail(tx, { kind, accountType, to, locale: known.locale }, info, now);
        return;
      }
      const [pending] = await tx
        .select({ locale: accessRequest.locale })
        .from(accessRequest)
        .where(and(eq(accessRequest.email, email), eq(accessRequest.status, PENDING)));
      if (pending) {
        const to = { recipient: email };
        const kind = 'staff-request-pending';
        await requestEmail(tx, { kind, accountType, to, locale: pending.locale }, info, now);
        return;
      }
      await tx.insert(accessRequest).values({
        id: newId(now),
        name,
        email,
        cityId,
        role,
        unitIds: [...unitIds],
        locale,
        status: PENDING,
        createdAt: now,
      });
    });
  }

  async list(
    actor: StaffActor,
    status: AccessRequestStatus,
    { afterId, limit }: PageRequest,
  ): Promise<AccessRequestPage> {
    const { db } = this.context;
    const approver = await requireApprover(db, actor);
    const scope =
      approver.role === 'PLATFORM_ADMIN' || !approver.cityId
        ? undefined
        : and(
            eq(accessRequest.cityId, approver.cityId),
            inArray(accessRequest.role, [...PORTAL_ADMIN_MANAGES]),
          );
    const after = afterId ? gt(accessRequest.id, afterId) : undefined;
    const rows = await db
      .select()
      .from(accessRequest)
      .where(and(scope, eq(accessRequest.status, status), after))
      .orderBy(asc(accessRequest.id))
      .limit(limit + 1);
    const page = toApiPage(rows, limit);
    return { ...page, items: await this.toView(page.items) };
  }

  /** STF-03. The approver may correct the role, city and units while approving. */
  async decide(
    actor: StaffActor,
    id: string,
    body: AccessDecisionRequest,
    info: RequestInfo,
  ): Promise<AccessRequest> {
    const { db, clock } = this.context;
    const isApproval = body.decision === 'APPROVE';
    const approver = await requireApprover(db, actor);
    const [request] = await db.select().from(accessRequest).where(eq(accessRequest.id, id));
    if (!request) throw notFound();
    requireScope(approver, request);
    const wanted: Assignment = {
      role: body.role ?? request.role,
      cityId: body.cityId ?? request.cityId,
      unitIds: body.unitIds ?? request.unitIds,
    };
    if (isApproval) requireScope(approver, wanted);
    if (request.status !== PENDING) throw alreadyDecided();
    // A unit that became inactive after the request is refused here (D-02).
    const read = isApproval ? await readCityUnitsFor(approver, this.context, wanted) : undefined;
    const assignment = read ? requireAssignment(wanted, read) : wanted;

    const decided = await db.transaction(async (tx) => {
      await lockName(tx, request.email);
      const decider = await requireApprover(tx, actor);
      requireScope(decider, request);
      if (isApproval) requireScope(decider, assignment);
      requireOpeningRight(decider, read);
      const [current] = await tx
        .select()
        .from(accessRequest)
        .where(eq(accessRequest.id, id))
        .for('update');
      if (current?.status !== PENDING) throw alreadyDecided();
      const decision = { decidedBy: decider.id, decidedAt: clock.now() };
      return isApproval
        ? this.approve(tx, current, assignment, decision, info)
        : this.reject(tx, current, body.reason, decision, info);
    });
    const [view] = await this.toView([decided], read);
    if (!view) throw notFound();
    return view;
  }

  private async approve(
    tx: Transaction,
    request: RequestRow,
    assignment: Assignment,
    decision: Decision,
    info: RequestInfo,
  ): Promise<RequestRow> {
    const now = decision.decidedAt;
    const { id, email, name, locale } = request;
    const [known] = await tx.select({ id: staff.id }).from(staff).where(eq(staff.email, email));
    if (known) throw conflict('This address already has a staff account');

    const staffId = newId(now);
    await tx.insert(staff).values({
      id: staffId,
      email,
      name,
      locale,
      status: 'ACTIVE',
      createdAt: now,
    });
    await saveRole(tx, staffId, assignment);
    await insertEmailRequest(
      tx,
      {
        kind: 'staff-access-approved',
        accountType: 'STAFF',
        to: { accountId: staffId },
        locale,
        accessRequestId: id,
      },
      now,
    );
    await writeAudit(
      tx,
      {
        actorId: decision.decidedBy,
        subjectType: 'ACCESS_REQUEST',
        subjectId: id,
        action: 'APPROVE',
        old: { status: PENDING, ...scopeOf(request) },
        new: { status: 'APPROVED', staffId, ...scopeOf(assignment) },
      },
      now,
    );
    const data = { accessRequestId: id, decision: 'APPROVED' } as const;
    await publish(tx, { type: 'staff.access-decided.v1', data }, info, now);
    const { role, cityId } = assignment;
    const unitIds = [...assignment.unitIds];
    return this.save(tx, id, { status: 'APPROVED', ...decision, role, cityId, unitIds });
  }

  private async reject(
    tx: Transaction,
    { id }: RequestRow,
    reason: string | undefined,
    decision: Decision,
    info: RequestInfo,
  ): Promise<RequestRow> {
    const now = decision.decidedAt;
    await writeAudit(
      tx,
      {
        actorId: decision.decidedBy,
        subjectType: 'ACCESS_REQUEST',
        subjectId: id,
        action: 'REJECT',
        old: { status: PENDING },
        new: { status: 'REJECTED' },
      },
      now,
    );
    const data = { accessRequestId: id, decision: 'REJECTED' } as const;
    await publish(tx, { type: 'staff.access-decided.v1', data }, info, now);
    return this.save(tx, id, { status: 'REJECTED', ...decision, reason: reason?.trim() || null });
  }

  private async save(
    tx: Transaction,
    id: string,
    values: Partial<RequestRow>,
  ): Promise<RequestRow> {
    const [row] = await tx
      .update(accessRequest)
      .set(values)
      .where(eq(accessRequest.id, id))
      .returning();
    if (!row) throw notFound();
    return row;
  }

  private async toView(rows: readonly RequestRow[], read?: CityUnits): Promise<AccessRequest[]> {
    return (await describeScopes(this.context, rows, read)).map(({ row, city, units }) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      city,
      role: row.role,
      units,
      locale: row.locale,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
    }));
  }
}
