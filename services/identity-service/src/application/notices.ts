import type {
  EmailTemplate,
  Notice,
  ResidentContact,
  StaffContact,
} from '@msrp/contracts/internal';
import { describeError, ProblemError } from '@msrp/service-kit';
import { and, eq, isNotNull } from 'drizzle-orm';
import { isLinkUsable } from '../domain/one-time-link.ts';
import {
  accessRequest,
  citizen,
  emailRequest,
  staff,
  staffRole,
} from '../infrastructure/schema.ts';
import type { Context } from './context.ts';

type EmailRequestRow = typeof emailRequest.$inferSelect;

/**
 * The request is over: cancelled, used or expired. The email must not be sent. Always 410: a 404
 * could also come from a wrong address, and then the email must be retried.
 */
const gone = () => new ProblemError(410, 'NOT_FOUND', 'Nothing to send');

/** Links hold no personal data and never sign in (NOT-06). The token stays in the fragment. */
function linksFor(context: Context, { id, kind }: EmailRequestRow): Notice['links'] {
  const { citizenWebUrl, servicePortalUrl, links } = context;
  const token = () => links.create(id, kind);
  const byKind: Record<EmailTemplate, () => Notice['links']> = {
    'email-confirmation': () => ({ primary: `${citizenWebUrl}/confirm-email#t=${token()}` }),
    'account-exists': () => ({
      primary: `${citizenWebUrl}/sign-in`,
      secondary: `${citizenWebUrl}/forgot-password`,
    }),
    'password-reset': () => ({ primary: `${citizenWebUrl}/reset-password#t=${token()}` }),
    'staff-access-approved': () => ({ primary: `${servicePortalUrl}/set-password#t=${token()}` }),
    'staff-access-rejected': () => ({ primary: `${servicePortalUrl}/request-access` }),
    'staff-account-exists': () => ({ primary: `${servicePortalUrl}/sign-in` }),
    'staff-request-pending': () => ({}),
    'staff-password-reset': () => ({ primary: `${servicePortalUrl}/set-password#t=${token()}` }),
  };
  return byKind[kind]();
}

async function recipientOf({ db }: Context, row: EmailRequestRow): Promise<string | null> {
  if (!row.accountId) return row.recipient;
  const table = row.accountType === 'STAFF' ? staff : citizen;
  const [account] = await db
    .select({ email: table.email })
    .from(table)
    .where(eq(table.id, row.accountId));
  return account?.email ?? null;
}

async function toNotice(context: Context, row: EmailRequestRow): Promise<Notice> {
  const isOver = row.expiresAt ? !isLinkUsable(row, context.clock.now()) : row.cancelledAt !== null;
  const recipient = isOver ? null : await recipientOf(context, row);
  if (!recipient) throw gone();
  return {
    template: row.kind,
    recipient,
    locale: row.locale,
    links: linksFor(context, row),
    ...(row.linkHours ? { linkValidHours: row.linkHours } : {}),
  };
}

export async function emailRequestNotice(context: Context, id: string): Promise<Notice> {
  const [row] = await context.db.select().from(emailRequest).where(eq(emailRequest.id, id));
  if (!row) throw gone();
  return toNotice(context, row);
}

/** NOT-05: the decision, with a link to set the password or the optional reason. */
export async function accessRequestNotice(context: Context, id: string): Promise<Notice> {
  const { db, servicePortalUrl } = context;
  const [request] = await db.select().from(accessRequest).where(eq(accessRequest.id, id));
  if (!request || request.status === 'PENDING') throw gone();
  if (request.status === 'APPROVED') {
    const [row] = await db.select().from(emailRequest).where(eq(emailRequest.accessRequestId, id));
    if (!row) throw gone();
    return toNotice(context, row);
  }
  return {
    template: 'staff-access-rejected',
    recipient: request.email,
    locale: request.locale,
    links: { primary: `${servicePortalUrl}/request-access` },
    ...(request.reason ? { reason: request.reason } : {}),
  };
}

const unavailable = () =>
  new ProblemError(503, 'SERVICE_UNAVAILABLE', 'Service is temporarily unavailable');

/** The log line never says whom the read was about. */
const notRead = (message: string) => (cause: unknown) => {
  const entry = { service: 'identity-service', level: 'error', message };
  console.error(JSON.stringify({ ...entry, error: describeError(cause) }));
  throw unavailable();
};

/** For emails about complaints: the address and language at the moment of sending. */
export async function residentContact({ db }: Context, id: string): Promise<ResidentContact> {
  const [row] = await db
    .select({ email: citizen.email, locale: citizen.locale, deletedAt: citizen.deletedAt })
    .from(citizen)
    .where(eq(citizen.id, id))
    .catch(notRead('contact not read'));
  if (!row?.email || row.deletedAt) throw gone();
  return { email: row.email, locale: row.locale ?? 'uk' };
}

/** Who gets emails about a city. A password proves that the address is theirs. */
const activeControllerOf = (cityId: string) =>
  and(
    ...[eq(staffRole.cityId, cityId), eq(staffRole.role, 'CONTROLLER')],
    ...[eq(staff.status, 'ACTIVE'), isNotNull(staff.passwordHash)],
  );

/** For emails about units of a city: the people who get them, IDs only. */
export async function cityControllers({ db }: Context, cityId: string): Promise<string[]> {
  const rows = await db
    .selectDistinct({ id: staff.id })
    .from(staff)
    .innerJoin(staffRole, eq(staffRole.staffId, staff.id))
    .where(activeControllerOf(cityId))
    .catch(notRead('controllers not read'));
  return rows.map(({ id }) => id);
}

/** The address and language at the moment of sending, if this person still gets such emails. */
export async function controllerContact(
  { db }: Context,
  cityId: string,
  staffId: string,
): Promise<StaffContact> {
  const [row] = await db
    .select({ email: staff.email, locale: staff.locale })
    .from(staff)
    .innerJoin(staffRole, eq(staffRole.staffId, staff.id))
    .where(and(eq(staff.id, staffId), activeControllerOf(cityId)))
    .limit(1)
    .catch(notRead('contact of a controller not read'));
  if (!row) throw gone();
  return row;
}
