import type { Clock } from '@msrp/service-kit';
import { logError } from './log.ts';

/** Every city with its time zone, also a disabled one. */
export interface CityDirectory {
  timeZones(): Promise<ReadonlyMap<string, string>>;
}
export type ZoneAnswer =
  | { readonly timeZone: string }
  /** `NOT_LISTED`: the directory answered, without this city. */
  | { readonly timeZone: null; readonly reason: 'NOT_LISTED' | 'NO_ANSWER' };

/** How long an answer is used without asking again. */
export const FRESH_MS = 5 * 60_000;
/** How long nobody asks after a question that failed. */
export const PAUSE_MS = 30_000;

/** Time zones of cities. The last known one is kept for ever, and none is ever guessed (A-3). */
export class CityZones {
  private readonly known = new Map<string, { timeZone: string; at: number }>();
  private asking: Promise<boolean> | undefined;
  private failedAt: number | undefined;

  constructor(
    private readonly directory: CityDirectory,
    private readonly clock: Clock,
  ) {}

  async zoneOf(cityId: string): Promise<ZoneAnswer> {
    const remembered = this.known.get(cityId);
    const now = this.clock.now().getTime();
    if (remembered && now - remembered.at < FRESH_MS) return remembered;
    const isPaused = this.failedAt !== undefined && now - this.failedAt < PAUSE_MS;
    // Requests that wait at the same time share one question.
    if (!isPaused) this.asking ??= this.ask().finally(() => (this.asking = undefined));
    const isAnswered = !isPaused && (await this.asking);
    const last = this.known.get(cityId);
    if (last) return last;
    return { timeZone: null, reason: isAnswered ? 'NOT_LISTED' : 'NO_ANSWER' };
  }

  private async ask(): Promise<boolean> {
    try {
      const zones = await this.directory.timeZones();
      const at = this.clock.now().getTime();
      this.failedAt = undefined;
      for (const [cityId, timeZone] of zones) this.known.set(cityId, { timeZone, at });
      return true;
    } catch (error) {
      logError('the time zones of cities could not be read', error);
      this.failedAt = this.clock.now().getTime();
      return false;
    }
  }
}
