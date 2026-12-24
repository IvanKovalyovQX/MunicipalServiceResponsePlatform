import type { StaffMe } from '@msrp/contracts';

/** Time for the last answer to arrive: the browser must not ask before the server's limit. */
const GRACE_MS = 1000;

/** When the session ends, by the clock of this browser. */
export interface SessionTimes {
  /** The last answer to a request that needs the session. */
  readonly activeAt: number;
  readonly idleMs: number;
  /** Nothing extends the session past this moment. */
  readonly limitAt: number;
  readonly warningMs: number;
  /** The person has read that the session cannot be extended. */
  readonly dismissed: boolean;
}

export type SessionPhase =
  | { readonly kind: 'active'; readonly warnsAt: number }
  /** `idle` can be extended, `final` cannot. */
  | { readonly kind: 'idle' | 'final'; readonly endsAt: number }
  | { readonly kind: 'ended' };

/** Then nothing here can be counted any more. Clocks are often corrected by a few seconds. */
const isClockSetBack = ({ activeAt }: SessionTimes, now: number) => now < activeAt - 60_000;

export function phaseAt(times: SessionTimes, now: number): SessionPhase {
  const { activeAt, idleMs, limitAt, warningMs } = times;
  const idleAt = activeAt + idleMs;
  const endsAt = Math.min(idleAt, limitAt);
  if (now >= endsAt + GRACE_MS) return { kind: 'ended' };
  if (now < endsAt - warningMs) return { kind: 'active', warnsAt: endsAt - warningMs };
  return { kind: idleAt < limitAt ? 'idle' : 'final', endsAt };
}

/** A timer may stand still while the computer sleeps, so none is longer than this. */
const LONGEST_WAIT_MS = 30_000;

/** What the open page does now, and when it looks again. It always looks again. */
export function nextCheck(times: SessionTimes, now: number) {
  const phase = phaseAt(times, now);
  if (phase.kind === 'ended' || isClockSetBack(times, now)) {
    return { askServer: true, waitMs: LONGEST_WAIT_MS };
  }
  const waitMs = phase.kind === 'active' ? phase.warnsAt - now + 1 : 1000;
  return { askServer: false, waitMs: Math.min(waitMs, LONGEST_WAIT_MS) };
}

/** Holds the times of the signed-in person. The times themselves never change, only the object. */
export class SessionClock {
  private times: SessionTimes | undefined;
  private readonly listeners = new Set<() => void>();

  readonly read = () => this.times;
  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  /** Called with the server's answer, so the end counted here is never before the real one. */
  start({ idleSeconds, endsInSeconds, warningSeconds }: StaffMe['session'], now: number): void {
    const times = {
      activeAt: now,
      idleMs: idleSeconds * 1000,
      limitAt: now + endsInSeconds * 1000,
      warningMs: warningSeconds * 1000,
      dismissed: false,
    };
    const isStillFinal = phaseAt(times, now).kind === 'final';
    this.set({ ...times, dismissed: isStillFinal && this.times?.dismissed === true });
  }

  /** The session was used, here or in another tab. */
  active(at: number): void {
    if (this.times && at > this.times.activeAt) this.set({ ...this.times, activeAt: at });
  }

  dismiss(): void {
    if (this.times) this.set({ ...this.times, dismissed: true });
  }

  stop(): void {
    this.set(undefined);
  }

  private set(times: SessionTimes | undefined): void {
    this.times = times;
    this.listeners.forEach((listener) => listener());
  }
}
