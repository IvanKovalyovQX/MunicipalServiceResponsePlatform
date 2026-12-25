import type { DomainEvent } from '@msrp/contracts/events';
import type { EmailTemplate } from '@msrp/contracts/internal';

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const RETRY_LIMIT = 24 * HOUR;

/** One email to send. Holds IDs only: the address and links are fetched at send time. */
export interface Delivery {
  readonly eventId: string;
  readonly correlationId: string;
  readonly kind: EmailTemplate;
  readonly referenceId: string;
  readonly attempts: number;
  readonly createdAt: Date;
}

/** The email an event asks for, or null when the event asks for none. */
export function emailFor(event: DomainEvent): Pick<Delivery, 'kind' | 'referenceId'> | null {
  switch (event.type) {
    case 'identity.email-requested.v1':
      return { kind: event.data.kind, referenceId: event.data.emailRequestId };
    case 'staff.access-decided.v1':
      return {
        kind:
          event.data.decision === 'APPROVED' ? 'staff-access-approved' : 'staff-access-rejected',
        referenceId: event.data.accessRequestId,
      };
    default:
      return null;
  }
}

/** What the retry rules look at. */
type Retried = Pick<Delivery, 'attempts' | 'createdAt'>;

/** Retrying has ended (DF-26). A first attempt is always made, however late the row is read. */
export function isPastRetryLimit(delivery: Retried, now: Date): boolean {
  return delivery.attempts > 0 && now.getTime() - delivery.createdAt.getTime() > RETRY_LIMIT;
}

/**
 * When to try again after a failure at `now`, or null to give up (spec 5.8). Delays double from
 * 30 s to 5 minutes during the first hour, then are hourly. The last attempt is at 24 hours.
 */
export function nextAttemptAt(delivery: Retried, now: Date): Date | null {
  const limit = delivery.createdAt.getTime() + RETRY_LIMIT;
  if (now.getTime() >= limit) return null;
  const inFirstHour = now.getTime() - delivery.createdAt.getTime() < HOUR;
  const delay = inFirstHour ? Math.min(30 * SECOND * 2 ** delivery.attempts, 5 * MINUTE) : HOUR;
  return new Date(Math.min(now.getTime() + delay, limit));
}
