import type { DomainEvent } from '@msrp/contracts/events';
import type {
  ComplaintEmail,
  ComplaintRecipients,
  ComplaintResult,
  ComplaintTemplate,
  ResidentContact,
} from '@msrp/contracts/internal';
import { DeliveryError } from './delivery-error.ts';
import { ADDRESS } from './notice.ts';

/** One result of a complaint that people are told about. Holds IDs only. */
export interface ComplaintNotice {
  readonly eventId: string;
  readonly correlationId: string;
  readonly kind: ComplaintResult;
  readonly complaintId: string;
  /** The number of the closing. Null for the other results. */
  readonly resolutionNo: number | null;
  readonly attempts: number;
  /** When the event arrived here. Retrying ends 24 hours later. */
  readonly createdAt: Date;
}

/** One email to one resident about a notice, with attempts of its own. */
export interface ComplaintDelivery extends ComplaintNotice {
  /** Also the Message-ID, the same for every attempt. */
  readonly id: string;
  readonly residentId: string;
}

/** What an event asks to tell, or null when it asks for nothing. */
export function noticeFor(
  event: DomainEvent,
): Pick<ComplaintNotice, 'kind' | 'complaintId' | 'resolutionNo'> | null {
  switch (event.type) {
    case 'complaint.created.v1':
      return { kind: 'received', complaintId: event.data.complaintId, resolutionNo: null };
    case 'complaint.closed.v1': {
      const { complaintId, resolutionNo } = event.data;
      return { kind: 'closed', complaintId, resolutionNo };
    }
    case 'complaint.rejected.v1':
      return { kind: 'rejected', complaintId: event.data.complaintId, resolutionNo: null };
    default:
      return null;
  }
}

export function templateFor(
  kind: ComplaintResult,
  role: ComplaintEmail['role'],
): ComplaintTemplate {
  const isAuthor = role === 'AUTHOR';
  switch (kind) {
    case 'received':
      return 'complaint-received';
    case 'closed':
      return isAuthor ? 'complaint-closed-author' : 'complaint-closed-subscriber';
    case 'rejected':
      return isAuthor ? 'complaint-rejected-author' : 'complaint-rejected-subscriber';
  }
}

export const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isTextPair = (value: unknown): value is { uk: string; en: string } =>
  isRecord(value) && typeof value.uk === 'string' && typeof value.en === 'string';
export const isName = (value: unknown): value is { uk: string; en: string } =>
  isTextPair(value) && value.uk !== '' && value.en !== '';
const isTime = (value: unknown): value is string =>
  typeof value === 'string' && !Number.isNaN(Date.parse(value));
const isRole = (value: unknown): value is ComplaintEmail['role'] =>
  value === 'AUTHOR' || value === 'SUBSCRIBER';

function isTimeZone(value: unknown): value is string {
  try {
    return (
      typeof value === 'string' &&
      value !== '' &&
      Boolean(new Intl.DateTimeFormat('en', { timeZone: value }))
    );
  } catch {
    return false;
  }
}

/** The answer is wrong. The code never holds a value. */
export function check(valid: boolean, code: string): asserts valid {
  if (!valid) throw new DeliveryError(code);
}

/** The IDs of the recipients. Their role is read again before each attempt. */
export function parseRecipients(value: unknown): string[] {
  const code = 'INVALID_RECIPIENTS';
  check(isRecord(value) && Array.isArray(value.recipients), code);
  const ids = (value.recipients as unknown[]).map((recipient) => {
    check(isRecord(recipient) && isRole(recipient.role), code);
    const { residentId } = recipient as { residentId: unknown };
    check(typeof residentId === 'string' && UUID.test(residentId), code);
    return residentId;
  });
  return [...new Set(ids)] satisfies ComplaintRecipients['recipients'][number]['residentId'][];
}

/**
 * The content of an email, checked against what its reader may see (D-05): a missing value is an
 * error, and one that is not for this reader is dropped here as well.
 */
export function parseComplaintEmail(value: unknown, kind: ComplaintResult): ComplaintEmail {
  const code = 'INVALID_CONTENT';
  check(isRecord(value) && isRole(value.role), code);
  const { role, category, submittedAt, timeZone, number, object, reason } = value;
  const isAuthor = role === 'AUTHOR';
  check(isAuthor || kind !== 'received', code);
  check(isName(category) && isTime(submittedAt) && isTimeZone(timeZone), code);
  const email: ComplaintEmail = { role, category, submittedAt, timeZone };
  if (isAuthor) {
    check(Number.isSafeInteger(number), code);
    email.number = Number(number);
  }
  if (isAuthor || kind !== 'rejected') {
    check(isRecord(object) && isName(object.title), code);
    check(object.detail === null || isTextPair(object.detail), code);
    email.object = { title: object.title, detail: object.detail };
  }
  if (kind === 'closed') {
    check(isTime(value.closedAt), code);
    email.closedAt = value.closedAt;
  }
  if (kind === 'rejected') {
    check(isTime(value.rejectedAt) && isName(reason), code);
    email.rejectedAt = value.rejectedAt;
    email.reason = reason;
  }
  return email;
}

export function parseContact(value: unknown): ResidentContact {
  const code = 'INVALID_CONTACT';
  check(isRecord(value), code);
  const { email, locale } = value;
  check(typeof email === 'string' && ADDRESS.test(email), code);
  check(locale === 'uk' || locale === 'en', code);
  return { email, locale };
}
