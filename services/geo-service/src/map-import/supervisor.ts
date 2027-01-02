import { randomUUID } from 'node:crypto';
import { describeError, type Clock } from '@msrp/service-kit';
import type { LocalizedText } from '../domain/map.ts';
import type { JobFailure } from '../domain/boundary-publication.ts';
import { LEASE_MS, UPDATE_LIMIT_MS } from '../domain/map-update.ts';
import type { JobKind } from './job-session.ts';

export interface TakenUpdate {
  readonly kind: JobKind;
  readonly id: string;
  readonly holder: string;
  readonly cityId: string;
  readonly startedAt: Date;
  /** Set when an admin confirmed the report or the draft: then it is published, otherwise prepared. */
  readonly confirmedAt: Date | null;
}

/** The updates as the import process sees them. Every change names the holder. */
export interface UpdateQueue {
  /** A sign of life, which the panel reads. */
  sign(now: Date): Promise<void>;
  /** The update that waits, unless another process was faster. */
  take(holder: string, now: Date, leaseUntil: Date): Promise<TakenUpdate | null>;
  /** False when the update was cancelled, replaced or ended. */
  renew(update: TakenUpdate, leaseUntil: Date): Promise<boolean>;
  /** False when it had ended already, also when it is published and only the answer was lost. */
  fail(
    update: TakenUpdate,
    failure: { code: JobFailure; districts: readonly LocalizedText[] },
    now: Date,
  ): Promise<boolean>;
  /** Ends what the job still does in the database. */
  endSessions(updateId: string): Promise<void>;
  /** Updates whose download is still needed. */
  kept(now: Date): Promise<readonly string[]>;
}

/** The class and the code of an error, for the log only. */
export interface ErrorReason {
  readonly type: string;
  readonly code?: string;
}

/** `null` when the job ended without saying how. */
export type JobOutcome =
  | {
      readonly kind: 'done';
      /** The map is published, but no data was kept for a new version. */
      readonly isUnsaved?: true;
    }
  | {
      readonly kind: 'failed';
      readonly code: JobFailure;
      readonly districts: readonly LocalizedText[];
      readonly reason?: ErrorReason;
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
  /** Ends containers that a publication left behind. */
  readonly removeContainers: () => Promise<void>;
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
  private isFirst = true;

  constructor(private readonly options: SupervisorOptions) {}

  /** One round: the sign of life, then the job that runs, or the next one. */
  async poll(): Promise<void> {
    const { queue, cleanUp, clock } = this.options;
    const { current } = this;
    try {
      if (current) await this.watch(current);
      await queue.sign(clock.now());
      if (this.current) return;
      if (this.isFirst) await this.removeContainers();
      this.isFirst = false;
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
    const { startedAt, confirmedAt } = current.update;
    if (now >= later(confirmedAt ?? startedAt, UPDATE_LIMIT_MS)) {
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
      if (outcome?.kind === 'done') {
        if (outcome.isUnsaved) report(update, 'warn', { message: 'No map data was saved' });
        this.forget(current);
      } else {
        const { code = 'INTERNAL', districts = [], reason } = outcome ?? {};
        await this.end(current, code, districts, reason);
      }
    });
  }

  /** Without Docker nothing is published, but updates are still prepared. */
  private async removeContainers(): Promise<void> {
    try {
      await this.options.removeContainers();
    } catch (error) {
      log(error);
    }
  }

  private forget(current: Current): void {
    current.isEnded = true;
    if (this.current === current) this.current = null;
  }

  /** Without a code the update has ended already, and only the job is stopped. */
  private async end(
    current: Current,
    code?: JobFailure,
    districts: readonly LocalizedText[] = [],
    reason?: ErrorReason,
  ): Promise<void> {
    if (current.isEnded) return;
    current.isEnded = true;
    const { update } = current;
    const tell = (message: string) => {
      if (!code || !update.confirmedAt) return;
      report(update, 'error', { message, code, error: reason });
    };
    const { queue, clock } = this.options;
    current.job.kill();
    // A container does not end with the process that started it.
    if (update.confirmedAt) await this.removeContainers();
    try {
      const hasFailed =
        code &&
        (await queue.fail(update, { code, districts }, clock.now()).catch((error: unknown) => {
          // The last statement may have been stored before the database went away.
          tell('It is not known whether the map was published');
          throw error;
        }));
      if (hasFailed) tell('The map was not published');
      await queue.endSessions(update.id);
    } catch (error) {
      // The lease ends by itself, and every reader then sees an interrupted update.
      log(error);
    } finally {
      this.forget(current);
    }
  }
}

/** Codes and IDs only: an error of the database repeats what it was given. */
function report({ id, cityId }: TakenUpdate, level: 'warn' | 'error', what: object): void {
  const service = 'geo-service';
  console[level](JSON.stringify({ service, level, updateId: id, cityId, ...what }));
}

function log(error: unknown): void {
  const service = 'geo-service';
  console.error(JSON.stringify({ service, level: 'error', error: describeError(error) }));
}
