import { setTimeout as pause } from 'node:timers/promises';
import { logError } from '../application/log.ts';

/** The signal tells long work that the service is stopping. */
type Work = (stopping: AbortSignal) => Promise<boolean | void>;

/** Repeats a piece of work until stopped. A failure is logged and the work goes on later. */
export class Background {
  private readonly stopping = new AbortController();
  private readonly loops: Promise<void>[] = [];

  /** `work` returns true to go on at once. Two runs of one loop never overlap. */
  every(seconds: number, name: string, work: Work): void {
    this.loops.push(this.loop(seconds, name, work));
  }

  async stop(): Promise<void> {
    this.stopping.abort();
    await Promise.all(this.loops);
  }

  private async loop(seconds: number, name: string, work: Work) {
    const { signal } = this.stopping;
    while (!signal.aborted) {
      const goesOn = await work(signal).catch((error: unknown) =>
        logError(`${name} failed`, error),
      );
      if (goesOn !== true) {
        await pause(seconds * 1000, undefined, { signal }).catch(() => undefined);
      }
    }
  }
}
