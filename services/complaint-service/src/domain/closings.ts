import type { LogEntry } from './transitions.ts';

/** A closing as the log tells it, with the reopening that undid it. */
export interface Closing {
  readonly closedAt: Date;
  readonly comment: string | null;
  readonly reopened: { readonly at: Date; readonly reason: string } | null;
}

/** By the number of the closing. `log` is oldest first. Other entries are left out. */
export function closingsOf(log: readonly LogEntry[]): ReadonlyMap<number, Closing> {
  const closings = new Map<number, Closing>();
  let last = 0;
  for (const { action, payload, createdAt } of log) {
    const found = closings.get(last);
    if (action === 'close') {
      const { resolutionNo, comment } = payload as { resolutionNo: number; comment: string | null };
      last = resolutionNo;
      closings.set(last, { closedAt: createdAt, comment, reopened: null });
    } else if (action === 'reopen' && found) {
      const { reason } = payload as { reason: string };
      closings.set(last, { ...found, reopened: { at: createdAt, reason } });
    }
  }
  return closings;
}
