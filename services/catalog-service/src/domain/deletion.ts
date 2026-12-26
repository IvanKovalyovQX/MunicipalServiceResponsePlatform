import type { Category } from './category.ts';

/**
 * ADM-07, D-02. A submission or transfer that saw the category enabled is saved within the answer
 * budget of complaint-service (4.8 s) or never, and the disabling itself is saved within
 * `ADMIN_WRITE_MS` (3 s). After this time complaint-service therefore sees every complaint.
 * `scripts/deletion-timing.spec.mjs` compares the three numbers.
 */
export const DELETION_WAIT_MS = 10_000;

export type DeletionRefusal = 'VERSION_CONFLICT' | 'ENABLED' | 'TOO_EARLY';

/** Without a time nobody knows how long ago it was disabled, so it counts as too early. */
export function deletionRefusal(
  { version, enabled, disabledAt }: Category,
  seenVersion: number,
  now: Date,
): DeletionRefusal | null {
  if (version !== seenVersion) return 'VERSION_CONFLICT';
  if (enabled) return 'ENABLED';
  if (!disabledAt || now.getTime() - disabledAt.getTime() < DELETION_WAIT_MS) return 'TOO_EARLY';
  return null;
}
