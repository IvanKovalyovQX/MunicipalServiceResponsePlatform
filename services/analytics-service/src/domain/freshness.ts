/** ANL-08. */
const LATE_AFTER_MS = 300_000;

/** `upToDateAt`: every event until then is in the figures. Null while that is not known. */
export const isLate = (upToDateAt: Date | null, now: Date): boolean =>
  upToDateAt === null || now.getTime() - upToDateAt.getTime() > LATE_AFTER_MS;
