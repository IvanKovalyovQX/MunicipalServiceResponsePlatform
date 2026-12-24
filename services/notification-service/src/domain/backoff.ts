const FIRST_MS = 1_000;
const LONGEST_MS = 30_000;

/** Wait after the given number of earlier failures in a row: 1 s doubling to 30 s (spec 5.8). */
export function backoffMs(earlierFailures: number): number {
  return Math.min(FIRST_MS * 2 ** earlierFailures, LONGEST_MS);
}
