import type { EventType } from '@msrp/contracts/events';

const DAY_MS = 24 * 60 * 60 * 1000;

/** An email that began to wait earlier than this is not sent any more (NOT-07, D-04). */
export const emailsFrom = (restoredAt: Date) => new Date(restoredAt.getTime() - DAY_MS);
/** A receiver may not know changes of data since then: it was saved at another moment. */
export const dataEventsFrom = (firstSnapshot: Date) => new Date(firstSnapshot.getTime() - DAY_MS);

type Treatment = 'ALWAYS' | 'DATA' | 'EMAIL' | 'NOTHING';
/** A new type of event must be decided here, or this does not compile. */
const TREATMENT: Readonly<Record<EventType, Treatment>> = {
  'citizen.deleted.v1': 'ALWAYS',
  'media.ready.v1': 'DATA',
  'media.failed.v1': 'DATA',
  'staff.access-changed.v1': 'DATA',
  'identity.email-requested.v1': 'EMAIL',
  'staff.access-decided.v1': 'EMAIL',
  'complaint.created.v1': 'EMAIL',
  'complaint.closed.v1': 'EMAIL',
  'complaint.rejected.v1': 'EMAIL',
  // Its receiver sends an email.
  'threshold.exceeded.v1': 'EMAIL',
  // Only `analytics-service` receives these, and it reads the whole history when it starts.
  // Nobody receives `staff.blocked.v1`.
  'staff.blocked.v1': 'NOTHING',
  'complaint.taken.v1': 'NOTHING',
  'complaint.released.v1': 'NOTHING',
  'complaint.transferred.v1': 'NOTHING',
  'complaint.reopened.v1': 'NOTHING',
  'complaint.overdue.v1': 'NOTHING',
};
export const KNOWN_EVENTS = Object.keys(TREATMENT);
export const typesOf = (treatment: Treatment) =>
  (Object.keys(TREATMENT) as EventType[]).filter((type) => TREATMENT[type] === treatment);
