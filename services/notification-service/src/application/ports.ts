import type { Notice } from '@msrp/contracts/internal';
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
