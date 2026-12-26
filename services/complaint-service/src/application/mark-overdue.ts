import { logError, logInfo } from './log.ts';

/** The last complaint that a run has met. */
export interface OverdueCursor {
  readonly dueAt: Date;
  readonly id: string;
}

export interface OverdueBatch {
  /** Every complaint met, marked or not. */
  readonly found: number;
  readonly marked: number;
  readonly failed: readonly { readonly complaintId: string; readonly error: unknown }[];
  /** Null when nothing was met. */
  readonly last: OverdueCursor | null;
}

export interface OverdueStore {
  /** Marks up to `limit` overdue complaints in one transaction, the earliest deadline first. */
  markBatch(limit: number, after: OverdueCursor | null): Promise<OverdueBatch>;
}

const BATCH = 100;

/**
 * Makes every overdue complaint a priority (SLA-02). One that fails waits for the next run and
 * does not stop the others. The cursor only moves on, so a run always ends. Several instances may
 * run it at the same time.
 */
export async function markOverdueComplaints(
  store: OverdueStore,
  stopping?: AbortSignal,
): Promise<void> {
  let count = 0;
  let after: OverdueCursor | null = null;
  try {
    for (let found = BATCH; found === BATCH && !stopping?.aborted;) {
      const batch: OverdueBatch = await store.markBatch(BATCH, after);
      for (const { complaintId, error } of batch.failed) {
        logError('complaint not marked as overdue', error, { complaintId });
      }
      count += batch.marked;
      after = batch.last;
      found = batch.found;
    }
  } finally {
    // Also when a later batch failed: what was committed before it stays.
    if (count > 0) logInfo('complaints became a priority', { count });
  }
}
