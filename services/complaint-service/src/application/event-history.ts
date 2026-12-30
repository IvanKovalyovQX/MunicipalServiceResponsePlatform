import type { ComplaintEventPage } from '@msrp/contracts/internal';

export interface EventHistory {
  /** Events in the order of their IDs, those after `after` if it is given. */
  read(after: string | null, limit: number): Promise<ComplaintEventPage>;
}
