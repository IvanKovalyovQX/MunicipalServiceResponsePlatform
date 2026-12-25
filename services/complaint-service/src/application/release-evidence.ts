import { logError, logInfo } from './log.ts';
import { CALL_MS, OutageError, type Media } from './ports.ts';
import type { StaffActionStore } from './staff-store.ts';

/**
 * Frees the files of closings that were never saved (spec 4.3). Only after their number is spent,
 * so no closing can need them. Twice, because a request to attach them can arrive at media-service
 * after the first time. Several instances may run it: every step can be repeated.
 */
export async function releaseSpentEvidence(
  store: Pick<StaffActionStore, 'findSpentAttempts' | 'markReleased' | 'forgetAttempt'>,
  media: Pick<Media, 'release'>,
  afterSeconds: number,
): Promise<void> {
  for (const attempt of await store.findSpentAttempts(afterSeconds)) {
    const { id, complaintId, resolutionNo, releasable, wasReleased } = attempt;
    try {
      if (releasable.length > 0) {
        const attachment = { complaintId, purpose: 'EVIDENCE', resolutionNo } as const;
        await media.release(attachment, releasable, CALL_MS);
      }
      await (wasReleased ? store.forgetAttempt(id) : store.markReleased(id));
      logInfo(wasReleased ? 'unfinished closing deleted' : 'evidence released', { complaintId });
    } catch (error) {
      logError('evidence not released yet', error, { complaintId });
      // Without an answer the others would fail too. One that is refused must not hold them up.
      if (error instanceof OutageError && error.status === undefined) return;
    }
  }
}
