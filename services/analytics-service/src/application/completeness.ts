import type { Clock } from '@msrp/service-kit';
import { pause } from './pause.ts';

/** Spec 4.5 allows 30 s. */
export const CHECK_EVERY_MS = 15_000;

/** What the running service knows about the events that its figures hold (D-1). */
export class Completeness {
  private drainedAt: Date | null = null;
  private refused = false;

  constructor(private readonly clock: Clock) {}

  /** Every event until then is applied. Null until that was seen once. */
  get upToDateAt(): Date | null {
    return this.drainedAt;
  }

  /** Whether an event was refused since this start. */
  get wasRefused(): boolean {
    return this.refused;
  }

  readonly noteRefused = (): void => {
    this.refused = true;
  };

  /** The moment before the question: an event that arrives during it may not be applied. */
  async check(isDrained: () => Promise<boolean>): Promise<void> {
    const asked = this.clock.now();
    // Without an answer nothing is known. The consumer logs why.
    if (await isDrained().catch(() => false)) this.drainedAt = asked;
  }

  async keepChecking(isDrained: () => Promise<boolean>, stopping: AbortSignal): Promise<void> {
    while (!stopping.aborted) {
      await this.check(isDrained);
      await pause(CHECK_EVERY_MS, stopping);
    }
  }
}
