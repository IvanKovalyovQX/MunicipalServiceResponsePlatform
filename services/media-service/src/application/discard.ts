import { setTimeout as pause } from 'node:timers/promises';
import { logError } from './log.ts';
import type { Storage } from './ports.ts';

/** How long somebody waits for objects to go. The gateway gives up after 5 s. */
const PATIENCE_MS = 2_000;

/** Deletes objects that the database has already given up. What fails is left to the sweep. */
export class Discard {
  /** Results may not match the database. True at start: an earlier process may have crashed. */
  mustCheckResults = true;

  constructor(private readonly storage: Storage) {}

  /**
   * The upload and every result of these files. The change is saved already, so slow storage does
   * not hold up the answer to it: the deletion goes on without the caller.
   */
  async files(ids: readonly string[]): Promise<void> {
    const waiting = new AbortController();
    await Promise.race([
      this.deleteFiles(ids),
      pause(PATIENCE_MS, undefined, { signal: waiting.signal }).catch(() => undefined),
    ]);
    waiting.abort();
  }

  private async deleteFiles(ids: readonly string[]): Promise<void> {
    for (const mediaId of ids) {
      await this.attempt(mediaId, async () => {
        await this.storage.deleteUpload(mediaId);
        await this.storage.deleteResults(`${mediaId}/`);
      });
    }
  }

  async upload(mediaId: string): Promise<void> {
    await this.attempt(mediaId, () => this.storage.deleteUpload(mediaId));
  }

  /** Only the objects of one attempt: another one may already be the result. */
  async results(mediaId: string, attempt: number): Promise<void> {
    await this.attempt(mediaId, () => this.storage.deleteResults(`${mediaId}/${attempt}/`));
  }

  private async attempt(mediaId: string, work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (error) {
      this.mustCheckResults = true;
      logError('objects not deleted yet', error, { mediaId });
    }
  }
}
