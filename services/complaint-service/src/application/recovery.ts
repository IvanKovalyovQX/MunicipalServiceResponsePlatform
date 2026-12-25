import { logError, logInfo } from './log.ts';
import { CALL_MS, OutageError, type Media } from './ports.ts';
import type { SubmissionStore } from './submission-store.ts';

/**
 * Frees the files of attempts that never became a complaint (spec 4.5). Twice, because a request
 * to attach them can arrive at media-service after the first time. Several instances may run it.
 */
export async function runRecovery(
  store: SubmissionStore,
  media: Pick<Media, 'release'>,
  afterSeconds: number,
): Promise<void> {
  await store.forgetErased();
  for (const id of await store.findAbandoned(afterSeconds)) {
    const claimed = await store.claimAbandoned(id, afterSeconds);
    if (!claimed) continue;
    const { attempt, isReleased } = claimed;
    const { complaintId, mediaIds } = attempt;
    try {
      await media.release({ complaintId, purpose: 'REPORT' }, mediaIds, CALL_MS);
      await (isReleased ? store.remove(attempt) : store.retire(attempt));
      logInfo(isReleased ? 'unfinished submission deleted' : 'files released', { complaintId });
    } catch (error) {
      logError('files not released yet', error, { complaintId });
      await store.free(attempt, { keepsAge: true });
      // The others would fail too.
      if (error instanceof OutageError) return;
    }
  }
}
