/**
 * What a change does. A threshold has no version: the admin names the value that they saw.
 * Stale comes first, also when the wanted value is the present one.
 */
export function thresholdChange(
  current: number,
  { seenPercent, percent }: { readonly seenPercent: number; readonly percent: number },
): 'STALE' | 'SAME' | 'SET' {
  if (current !== seenPercent) return 'STALE';
  return current === percent ? 'SAME' : 'SET';
}
