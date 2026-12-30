import type { AnalyticsHistory } from '@msrp/contracts';

export interface HistoryReading {
  /** When a reading of the history last ended. Null when none has since the facts were emptied. */
  readonly lastReadAt: Date | null;
  /** When a reading first applied every event. */
  readonly completedAt: Date | null;
}

/**
 * Whether the figures hold every event (D-1). `completedAt` stays once it is set, so an event that
 * was refused later, `wasRefused`, is known only to the running service.
 */
export function historyState(
  { lastReadAt, completedAt }: HistoryReading,
  wasRefused: boolean,
): AnalyticsHistory {
  if (!lastReadAt) return 'PREPARING';
  return completedAt && !wasRefused ? 'COMPLETE' : 'INCOMPLETE';
}
