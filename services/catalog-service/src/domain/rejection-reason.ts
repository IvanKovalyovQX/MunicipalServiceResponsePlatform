import type { LocalizedText } from '@msrp/contracts';
import { isSameText } from './category-texts.ts';

/** What an admin decides about a rejection reason. */
export interface ReasonContent {
  readonly name: LocalizedText;
  readonly enabled: boolean;
}
export interface Reason extends ReasonContent {
  readonly id: string;
  readonly cityId: string;
  /** Grows with every saved change. */
  readonly version: number;
}

/**
 * The code of an added reason. `complaint.rejected.v1` carries it and allows only capital letters,
 * digits and `_`: with any other code no rejection email would be sent.
 */
export const addedReasonCode = (uuid: string) => `ADDED_${uuid.toUpperCase().replaceAll('-', '_')}`;

/** The reason after a change, or null when nothing is different. */
export function changeReason(known: Reason, { name, enabled }: ReasonContent): Reason | null {
  if (isSameText(known.name, name) && known.enabled === enabled) return null;
  return { ...known, name, enabled, version: known.version + 1 };
}

/** Without an enabled reason nobody could reject a complaint (D-02). */
export const leavesNoReason = (
  known: Reason,
  wanted: Pick<ReasonContent, 'enabled'>,
  others: readonly Pick<ReasonContent, 'enabled'>[],
) => known.enabled && !wanted.enabled && !others.some(({ enabled }) => enabled);
