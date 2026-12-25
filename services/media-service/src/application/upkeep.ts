import type { Clock } from '@msrp/service-kit';
import type { Discard } from './discard.ts';
import { logInfo } from './log.ts';
import type { MediaStore, Storage } from './ports.ts';

const mediaIdOf = (key: string) => key.split('/')[0] ?? '';

/** Regular work that keeps storage equal to what the database says. */
export class Upkeep {
  constructor(
    private readonly store: MediaStore,
    private readonly storage: Storage,
    private readonly discard: Discard,
    private readonly clock: Clock,
  ) {}

  /** DF-10: removes unattached files that nobody used. The database decides, then objects go. */
  async cleanUp(): Promise<void> {
    for (;;) {
      const ids = await this.store.expire(this.clock.now());
      if (ids.length === 0) break;
      logInfo('expired files removed', { count: ids.length });
      await this.discard.files(ids);
    }
    this.discard.mustCheckResults = true;
  }

  /**
   * Deletes objects that the database no longer needs: an upload that came back through a
   * permission that is still valid, and what an outage or a crash left behind. An object whose ID
   * has no record is left alone, because it may belong to another installation.
   */
  async sweep(): Promise<void> {
    const failed = await this.store.failOverdue(this.clock.now());
    for (const mediaId of failed) {
      logInfo('file given up', { mediaId, status: 'FAILED', reason: 'PROCESSING_FAILED' });
    }
    if (failed.length > 0) this.discard.mustCheckResults = true;
    await this.store.forgetOwners(this.clock.now());
    // Everything above needs only the database, so it is done while storage is away.
    await this.storage.prepare();

    let deletedUploads = 0;
    for await (const keys of this.storage.uploadKeys()) {
      const states = await this.store.storageStates(keys);
      for (const key of keys) {
        if (states.get(key)?.needsUpload !== false) continue;
        await this.storage.deleteUpload(key);
        deletedUploads += 1;
      }
    }
    if (deletedUploads > 0) logInfo('uploads deleted', { count: deletedUploads });
    // Results are many and seldom wrong, so they are compared after a doubt and every hour.
    if (this.discard.mustCheckResults) await this.sweepResults();
  }

  private async sweepResults(): Promise<void> {
    this.discard.mustCheckResults = false;
    let deleted = 0;
    try {
      for await (const keys of this.storage.resultKeys()) {
        const states = await this.store.storageStates([...new Set(keys.map(mediaIdOf))]);
        for (const key of keys) {
          const needed = states.get(mediaIdOf(key))?.resultKeys;
          if (!needed || needed.includes(key)) continue;
          await this.storage.deleteResult(key);
          deleted += 1;
        }
      }
    } catch (error) {
      this.discard.mustCheckResults = true;
      throw error;
    }
    if (deleted > 0) logInfo('results deleted', { count: deleted });
  }
}
