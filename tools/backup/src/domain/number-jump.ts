/** Numbers that may have been given after the backup are skipped (D-08, DF-07). */
export const NUMBERS_SKIPPED = 10_000;

/**
 * The value to save as the last one given. The next complaint gets the number after it.
 * `saved` are the values of all readable backups: the newest can be of a damaged system.
 */
export const lastNumber = (restored: number, saved: readonly number[]) =>
  Math.max(restored, ...saved) + NUMBERS_SKIPPED;
