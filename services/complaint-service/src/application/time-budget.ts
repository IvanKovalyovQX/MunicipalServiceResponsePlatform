import { CALL_MS } from './ports.ts';
import { upstreamDown } from './problems.ts';

/** The gateway gives up after 5 s, so every answer has to be ready before (spec 4.3). */
const ANSWER_MS = 4_800;
const LAST_SAVE_MS = 4_000;
const SHORTEST_CALL_MS = 200;

/** How much of its time a request has left. Real time, not the clock of the domain. */
export class TimeBudget {
  private readonly startedAt: number;

  constructor(private readonly nowMs: () => number = () => performance.now()) {
    this.startedAt = nowMs();
  }

  leftMs(): number {
    return ANSWER_MS - (this.nowMs() - this.startedAt);
  }

  /** The limit of the next call. */
  callMs(): number {
    return Math.max(SHORTEST_CALL_MS, Math.min(CALL_MS, this.leftMs()));
  }

  /** Nothing that leads to saving starts later than this. */
  assertCanSave(): void {
    if (this.nowMs() - this.startedAt > LAST_SAVE_MS) throw upstreamDown();
  }
}
