import type { ComplaintEvent } from '../domain/complaint-facts.ts';

export interface HistoryPage {
  /** Not checked yet: one wrong event must not hide the others. */
  readonly events: readonly unknown[];
  readonly next: string | null;
}

export interface HistorySource {
  page(after: string | null, stopping?: AbortSignal): Promise<HistoryPage>;
}

export interface Counts {
  readonly complaints: number;
  readonly closings: number;
}

export interface FactStore {
  /** Changes nothing for an event that is known already. */
  apply(events: readonly ComplaintEvent[]): Promise<void>;
  /** The same for an event from the queue, which is remembered by its ID. */
  applyQueued(event: ComplaintEvent, now: Date): Promise<void>;
  /** A reading has ended. `isComplete`: every event of it was applied. */
  finishReading(isComplete: boolean, now: Date): Promise<void>;
  /** Removes all facts, and that the history is complete. */
  clear(): Promise<void>;
  count(): Promise<Counts>;
  /**
   * Runs `work` while no other reading or rebuild runs, in this process or another. `check` throws
   * when that can no longer be promised.
   */
  alone<T>(work: (check: () => void) => Promise<T>, stopping?: AbortSignal): Promise<T>;
  ping(): Promise<void>;
}
