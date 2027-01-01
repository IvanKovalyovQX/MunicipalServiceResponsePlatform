import { randomUUID } from 'node:crypto';
import { describeError, type Clock } from '@msrp/service-kit';
import type { LocalizedText } from '../domain/map.ts';
import { LEASE_MS, UPDATE_LIMIT_MS, type FailureCode } from '../domain/map-update.ts';

export interface TakenUpdate {
  readonly id: string;
  readonly holder: string;
  readonly startedAt: Date;
}

/** The updates as the import process sees them. Every change names the holder. */
export interface UpdateQueue {
  /** A sign of life, which the panel reads. */
  sign(now: Date): Promise<void>;
  /** The update that waits, unless another process was faster. */
  take(holder: string, now: Date, leaseUntil: Date): Promise<TakenUpdate | null>;
  /** False when the update was cancelled, replaced or ended. */
  renew(update: TakenUpdate, leaseUntil: Date): Promise<boolean>;
  fail(
    update: TakenUpdate,
    failure: { code: FailureCode; districts: readonly LocalizedText[] },
    now: Date,
  ): Promise<void>;
  /** Ends what the job still does in the database. */
  endSessions(updateId: string): Promise<void>;
  /** Updates whose download is still needed. */
  kept(now: Date): Promise<readonly string[]>;
}

/** `null` when the job ended without saying how. */
export type JobOutcome =
  | { readonly kind: 'done' }
  | {
      readonly kind: 'failed';
      readonly code: FailureCode;
      readonly districts: readonly LocalizedText[];
    }
  | null;

export interface RunningJob {
  readonly outcome: Promise<JobOutcome>;
  kill(): void;
}

export interface SupervisorOptions {
  readonly queue: UpdateQueue;
  readonly start: (update: TakenUpdate) => RunningJob;
  /** Removes the downloads of all other updates. */
  readonly cleanUp: (kept: readonly string[]) => Promise<void>;
  readonly clock: Clock;
}

interface Current {
  readonly update: TakenUpdate;
  readonly job: RunningJob;
  leaseUntil: Date;
  isEnded: boolean;
}

const later = (now: Date, ms: number) => new Date(now.getTime() + ms);

/**
 * Runs one job at a time in a process of its own, and ends it from outside. The work of a job
 * blocks its own process for a long time, so it could not watch a limit or a cancel by itself.
 */
export class Supervisor {
  private current: Current | null = null;

  constructor(private readonly options: SupervisorOptions) {}

  /** One round: the sign of life, then the job that runs, or the next one. */
  async poll(): Promise<void> {
    const { queue, cleanUp, clock } = this.options;
    const { current } = this;
    try {
      if (current) await this.watch(current);
      await queue.sign(clock.now());
      if (this.current) return;
      await cleanUp(await queue.kept(clock.now()));
      const now = clock.now();
      const leaseUntil = later(now, LEASE_MS);
      const update = await queue.take(randomUUID(), now, leaseUntil);
      if (update) this.begin(update, leaseUntil);
    } catch (error) {
      log(error);
      // Nobody may hold the update for longer than the lease says.
      if (current && clock.now() >= current.leaseUntil) await this.end(current);
    }
  }

  /** The process stops. Nothing continues by itself later. */
  async stop(): Promise<void> {
    const { current } = this;
    if (current) await this.end(current, 'INTERRUPTED');
  }

  private async watch(current: Current): Promise<void> {
    const { queue, clock } = this.options;
    const now = clock.now();
    if (now >= later(current.update.startedAt, UPDATE_LIMIT_MS)) {
      await this.end(current, 'TIMED_OUT');
      return;
    }
    const leaseUntil = later(now, LEASE_MS);
    if (await queue.renew(current.update, leaseUntil)) current.leaseUntil = leaseUntil;
    else await this.end(current);
  }

  private begin(update: TakenUpdate, leaseUntil: Date): void {
    const job = this.options.start(update);
    const current: Current = { update, job, leaseUntil, isEnded: false };
    this.current = current;
    void job.outcome.then(async (outcome) => {
      if (current.isEnded) return;
      if (outcome?.kind === 'done') this.forget(current);
      else {
        await this.end(current, outcome?.code ?? 'INTERNAL', outcome?.districts ?? []);
      }
    });
  }

  private forget(current: Current): void {
    current.isEnded = true;
    if (this.current === current) this.current = null;
  }

  /** Without a code the update has ended already, and only the job is stopped. */
  private async end(
    current: Current,
    code?: FailureCode,
    districts: readonly LocalizedText[] = [],
  ): Promise<void> {
    if (current.isEnded) return;
    current.isEnded = true;
    const { queue, clock } = this.options;
    current.job.kill();
    try {
      if (code) await queue.fail(current.update, { code, districts }, clock.now());
      await queue.endSessions(current.update.id);
    } catch (error) {
      // The lease ends by itself, and every reader then sees an interrupted update.
      log(error);
    } finally {
      this.forget(current);
    }
  }
}

function log(error: unknown): void {
  const service = 'geo-service';
  console.error(JSON.stringify({ service, level: 'error', error: describeError(error) }));
}
