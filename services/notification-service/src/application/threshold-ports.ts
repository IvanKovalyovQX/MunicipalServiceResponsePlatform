import type { StaffContact } from '@msrp/contracts/internal';
import type { ThresholdDelivery, ThresholdNotice, UnitName } from '../domain/threshold-email.ts';
import type { Outcome } from './ports.ts';

export type NewThresholdNotice = Omit<ThresholdNotice, 'attempts'>;

/** The state of a notice after its recipients were asked for. */
export type ThresholdNoticeOutcome =
  | { readonly status: 'EXPANDED'; readonly attempts: number; readonly staffIds: string[] }
  | Extract<Outcome, { readonly status: 'FAILED' | 'PENDING' }>;

/** Each `next` takes one due row that nobody else is handling. False when there is none. */
export interface ThresholdStore {
  /** Does nothing when the event is already known. */
  add(notice: NewThresholdNotice): Promise<void>;
  /** Saves the outcome and one waiting email for each recipient, together. */
  nextNotice(
    now: Date,
    handle: (notice: ThresholdNotice) => Promise<ThresholdNoticeOutcome>,
  ): Promise<boolean>;
  /** Every outcome but `PENDING` also forgets the controller. */
  nextDelivery(
    now: Date,
    handle: (delivery: ThresholdDelivery) => Promise<Outcome>,
  ): Promise<boolean>;
}

export interface ControllerSource {
  /** The IDs of those who get emails about the city. */
  recipients(notice: ThresholdNotice): Promise<string[]>;
  /** Null means that this person must not get the email any more. */
  contact(delivery: ThresholdDelivery): Promise<StaffContact | null>;
}

export interface UnitSource {
  /** Fails when the unit or its name is not known. */
  name(notice: ThresholdNotice): Promise<UnitName>;
}
