import type { Verdict } from '../application/ports.ts';

/**
 * Reads one answer of clamd. Null when it is not a complete verdict: only the exact words for a
 * clean file count as clean.
 */
export function readReply(reply: string): Verdict | null {
  if (reply === 'stream: OK\0') return 'CLEAN';
  if (/^INSTREAM size limit exceeded\. ERROR\0$/.test(reply)) return 'LIMIT_EXCEEDED';
  const found = /^stream: ([^\0]+) FOUND\0$/.exec(reply)?.[1];
  if (!found) return null;
  // With AlertExceedsMax the scanner reports what it did not read as a finding of this name.
  return found.startsWith('Heuristics.Limits.Exceeded') ? 'LIMIT_EXCEEDED' : 'UNSAFE';
}
