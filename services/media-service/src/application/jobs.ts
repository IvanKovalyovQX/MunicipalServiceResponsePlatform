import { mkdir, open } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import type { MediaKind } from '@msrp/contracts';
import type { Clock } from '@msrp/service-kit';
import { detectFormat, HEAD_BYTES, kindOf } from '../domain/formats.ts';
import { after, MAX_ATTEMPTS } from '../domain/media.ts';
import type { Discard } from './discard.ts';
import { logError, logInfo } from './log.ts';
import {
  OutageError,
  RefusedError,
  type Job,
  type MediaProcessor,
  type MediaStore,
  type Outcome,
  type Scanner,
  type Storage,
} from './ports.ts';
import { removeFolder } from './work-folder.ts';

export interface JobsOptions {
  readonly store: MediaStore;
  readonly storage: Storage;
  readonly discard: Discard;
  readonly scanner: Scanner;
  readonly processor: MediaProcessor;
  readonly clock: Clock;
  /** Holds one folder per running job. */
  readonly workFolder: string;
  readonly leaseSeconds: number;
  readonly retrySeconds: number;
}

const SAVE_RETRY_MS = 1_000;

/** Why a running job was stopped from outside. */
class Stopped extends Error {}

async function readHead(path: string): Promise<Uint8Array> {
  const file = await open(path);
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(HEAD_BYTES), 0, HEAD_BYTES, 0);
    return new Uint8Array(buffer).slice(0, bytesRead);
  } finally {
    await file.close();
  }
}

/** Turns uploads into cleaned copies. Several instances can work on one database. */
export class Jobs {
  private readonly shutdown = new AbortController();

  constructor(private readonly options: JobsOptions) {}

  /** Stops running jobs and gives their attempts back. */
  stop(): void {
    this.shutdown.abort(new Stopped('shutdown'));
  }

  /** False when nothing was waiting. */
  async processNext(kind: MediaKind): Promise<boolean> {
    if (this.shutdown.signal.aborted) return false;
    const { store, clock } = this.options;
    const job = await store.claim(kind, clock.now());
    if (!job) return false;
    await this.run(job);
    return true;
  }

  private async run(job: Job): Promise<void> {
    const { store, discard, clock, workFolder } = this.options;
    const { mediaId, attempt } = job;
    const startedAt = performance.now();
    const lost = new AbortController();
    const renewal = this.keepLease(job, lost);
    const folder = join(workFolder, job.token);
    try {
      const signal = AbortSignal.any([this.shutdown.signal, lost.signal]);
      const outcome = await this.convert(job, folder, signal).catch(async (error: unknown) => {
        if (!lost.signal.aborted) return this.judge(job, error);
        await this.discardResults(job);
        return null;
      });
      if (!outcome) return;
      const isSaved = await this.save(() => store.finish(job, outcome, clock.now()));
      if (!isSaved || outcome.status === 'FAILED') await this.discardResults(job);
      if (!isSaved) return;
      // A killed attempt may have stored something too, and nobody was left to delete it.
      for (let earlier = 1; earlier < attempt; earlier++) await discard.results(mediaId, earlier);
      logInfo('file processed', {
        mediaId,
        attempt,
        status: outcome.status,
        ...(outcome.status === 'FAILED' && { reason: outcome.reason }),
        durationMs: Math.round(performance.now() - startedAt),
      });
      await discard.upload(mediaId);
    } finally {
      clearInterval(renewal);
      await removeFolder(folder).catch((error: unknown) =>
        logError('work files not removed', error, { mediaId }),
      );
    }
  }

  /** Asks first: nothing that a saved record refers to may be deleted, whatever went wrong. */
  private async discardResults({ mediaId, attempt }: Job): Promise<void> {
    const { store, discard } = this.options;
    const states = await this.save(() => store.storageStates([mediaId]));
    const keys = states.get(mediaId)?.resultKeys ?? [];
    if (keys.some((key) => key.startsWith(`${mediaId}/${attempt}/`))) return;
    await discard.results(mediaId, attempt);
  }

  /** A finished conversion is not thrown away because the database is away for a moment. */
  private async save<T>(work: () => Promise<T>): Promise<T> {
    for (;;) {
      try {
        return await work();
      } catch (error) {
        if (this.shutdown.signal.aborted) throw error;
        logError('state not saved, will retry', error);
        await pause(SAVE_RETRY_MS);
      }
    }
  }

  private async convert(job: Job, folder: string, signal: AbortSignal): Promise<Outcome> {
    const { storage, scanner, processor } = this.options;
    const input = join(folder, 'in', 'file');
    await mkdir(join(folder, 'in'), { recursive: true });
    await mkdir(join(folder, 'out'));
    // Read once: everything below works on this copy, whatever happens to the upload meanwhile.
    const { checksum, isTooLong } = await storage.download(
      job.mediaId,
      input,
      job.limitBytes,
      signal,
    );
    if (isTooLong) throw new RefusedError('TOO_LARGE');

    const verdict = await scanner.scan(input, signal);
    if (verdict === 'UNSAFE') throw new RefusedError('UNSAFE');
    if (verdict === 'LIMIT_EXCEEDED') {
      logError('file not scanned completely', undefined, {
        mediaId: job.mediaId,
        code: 'SCAN_LIMIT_EXCEEDED',
      });
      throw new RefusedError('PROCESSING_FAILED');
    }

    const format = detectFormat(await readHead(input));
    if (!format || kindOf(format) !== job.kind) throw new RefusedError('UNSUPPORTED_FORMAT');

    const result = await processor.process(job.kind, folder, signal);
    const prefix = `${job.mediaId}/${job.attempt}`;
    const [fileKey, previewKey] = [`${prefix}/file`, `${prefix}/preview`];
    await storage.store(fileKey, result.file, result.contentType);
    await storage.store(previewKey, result.preview, 'image/jpeg');
    signal.throwIfAborted();
    return { status: 'READY', checksum, fileKey, previewKey };
  }

  /** The final state after a failure, or null when the file waits for another attempt. */
  private async judge(job: Job, error: unknown): Promise<Outcome | null> {
    if (error instanceof RefusedError) return { status: 'FAILED', reason: error.reason };
    const { store, discard, clock, retrySeconds } = this.options;
    const { mediaId, attempt } = job;
    if (this.shutdown.signal.aborted) {
      await discard.results(mediaId, attempt);
      await store.postpone(job, clock.now(), false);
      return null;
    }
    const isOutage = error instanceof OutageError;
    logError(isOutage ? 'dependency not available, will retry' : 'attempt failed', error, {
      mediaId,
      attempt,
      ...(isOutage && { dependency: error.dependency }),
    });
    if (!isOutage && attempt >= MAX_ATTEMPTS) {
      return { status: 'FAILED', reason: 'PROCESSING_FAILED' };
    }
    // While the job is still ours: the next one may get the same number, and with it the same keys.
    await discard.results(mediaId, attempt);
    const next = after(clock.now(), retrySeconds * 1000);
    await this.save(() => store.postpone(job, next, !isOutage));
    return null;
  }

  private keepLease(job: Job, lost: AbortController): NodeJS.Timeout {
    const { store, clock, leaseSeconds } = this.options;
    return setInterval(
      () => {
        store.renew(job, clock.now()).then(
          (isOurs) => {
            if (!isOurs) lost.abort(new Stopped('lease lost'));
          },
          // The database may be back before the lease ends. If not, `finish` finds out.
          (error: unknown) => logError('lease not renewed', error, { mediaId: job.mediaId }),
        );
      },
      (leaseSeconds * 1000) / 3,
    );
  }
}
