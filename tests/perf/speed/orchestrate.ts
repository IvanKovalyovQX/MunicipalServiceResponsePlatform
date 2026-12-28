import type { EventEmitter } from 'node:events';

export interface Stage {
  readonly name: string;
  /** Without it nothing can be measured, so its failure ends the run. */
  readonly isNeeded: boolean;
  /** Gives the reasons why the run is not a pass. */
  readonly run: () => Promise<readonly string[]>;
}
export interface Outcome {
  readonly reasons: readonly string[];
  readonly seconds: Readonly<Record<string, number>>;
  readonly isInterrupted: boolean;
}
export interface Around {
  readonly signals?: EventEmitter;
  readonly say?: (stage: string) => void;
}
const SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'];
const STRAY = ['uncaughtException', 'unhandledRejection'];
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * One stage after another, then the removal, whatever has happened. A missed limit does not end the
 * run. A signal ends it, and another one does not cut the removal short: pnpm passes it on twice.
 */
export async function orchestrate(
  stages: readonly Stage[],
  remove: () => Promise<readonly string[]>,
  { signals = process, say = () => undefined }: Around = {},
): Promise<Outcome> {
  const reasons: string[] = [];
  const seconds: Record<string, number> = {};
  let isInterrupted = false;
  let interrupt = () => {};
  const interrupted = new Promise<void>((resolve) => {
    interrupt = () => {
      isInterrupted = true;
      resolve();
    };
  });
  for (const name of SIGNALS) signals.on(name, interrupt);
  // Something that nobody waits for has failed. The program must not end before the removal.
  const stray = (error: unknown) => {
    if (!isInterrupted) reasons.push(`unexpected error: ${messageOf(error)}`);
  };
  for (const name of STRAY) signals.on(name, stray);
  const timed = async (name: string, work: () => Promise<readonly string[]>) => {
    const started = performance.now();
    say(name);
    try {
      reasons.push(...(await work()));
      return true;
    } catch (error) {
      if (!isInterrupted) reasons.push(`${name}: ${messageOf(error)}`);
      return false;
    } finally {
      seconds[name] = (performance.now() - started) / 1000;
    }
  };
  try {
    for (const { name, isNeeded, run } of stages) {
      const before = reasons.length;
      const isDone = await timed(name, async () => {
        const work = run();
        // An interrupted stage goes on until its processes are ended by the removal.
        work.catch(() => undefined);
        return (await Promise.race([work, interrupted])) ?? [];
      });
      if (isInterrupted || (isNeeded && (!isDone || reasons.length > before))) break;
    }
  } finally {
    await timed('removal', remove);
    for (const name of SIGNALS) signals.off(name, interrupt);
    for (const name of STRAY) signals.off(name, stray);
  }
  return { reasons, seconds, isInterrupted };
}
