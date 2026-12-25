import type { ComplaintEmail, Notice, ResidentContact } from '@msrp/contracts/internal';
import type { ComplaintDelivery, ComplaintNotice } from '../domain/complaint-notice.ts';
import type { Delivery } from '../domain/delivery.ts';
import type { RenderedEmail } from '../domain/templates.ts';

export type NewDelivery = Omit<Delivery, 'attempts'>;

/** The state of a delivery after it was handled. `attempts` is the new total. */
export type Outcome = { readonly attempts: number } & (
  | { readonly status: 'SENT'; readonly sentAt: Date }
  | { readonly status: 'CANCELLED' }
  | { readonly status: 'FAILED'; readonly errorCode?: string }
  | { readonly status: 'PENDING'; readonly errorCode: string; readonly nextAttemptAt: Date }
);

export interface DeliveryStore {
  /** Saves a delivery that is due at once. Does nothing when its event is already known. */
  add(delivery: NewDelivery): Promise<void>;
  /**
   * Takes one due delivery that no other instance is handling, and saves the outcome.
   * Returns false when there is none. `skip` lists event IDs to leave alone.
   */
  handleNextDue(
    now: Date,
    skip: readonly string[],
    handle: (delivery: Delivery) => Promise<Outcome>,
  ): Promise<boolean>;
  ping(): Promise<void>;
}

export interface NoticeSource {
  /** The content of the email, or null when it must not be sent any more. */
  fetch(delivery: Delivery): Promise<Notice | null>;
}

export interface Mailer {
  send(message: RenderedEmail & { readonly to: string; readonly id: string }): Promise<void>;
}

export type NewComplaintNotice = Omit<ComplaintNotice, 'attempts'>;

/** The state of a notice after its recipients were asked for. */
export type NoticeOutcome =
  | { readonly status: 'EXPANDED'; readonly attempts: number; readonly residentIds: string[] }
  | Exclude<Outcome, { readonly status: 'SENT' }>;

/** Each `next` takes one due row that nobody else is handling. False when there is none. */
export interface ComplaintDeliveryStore {
  /** Does nothing when the event is already known. */
  add(notice: NewComplaintNotice): Promise<void>;
  /** Saves the outcome and one waiting email for each recipient, together. */
  nextNotice(
    now: Date,
    handle: (notice: ComplaintNotice) => Promise<NoticeOutcome>,
  ): Promise<boolean>;
  /** Every outcome but `PENDING` also forgets the resident. `skip` lists IDs to leave alone. */
  nextDelivery(
    now: Date,
    skip: readonly string[],
    handle: (delivery: ComplaintDelivery) => Promise<Outcome>,
  ): Promise<boolean>;
  /** PRV-07: cancels what still waits for a deleted account, and forgets it. */
  forget(residentId: string): Promise<void>;
}

/** Null means that the email must not be sent any more. */
export interface ComplaintSource {
  recipients(notice: ComplaintNotice): Promise<string[] | null>;
  email(delivery: ComplaintDelivery): Promise<ComplaintEmail | null>;
}
export interface ContactSource {
  contact(delivery: ComplaintDelivery): Promise<ResidentContact | null>;
}
