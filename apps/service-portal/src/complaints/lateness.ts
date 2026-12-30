import type { StaffComplaintItem } from '@msrp/contracts';

const DAY = 86_400_000;

/**
 * Full days of 24 hours since the deadline, counted as the deadline itself is (SLA-01). Null for
 * what is not late. `now` is when the list was read.
 */
export function daysLate(
  { status, dueAt }: Pick<StaffComplaintItem, 'status' | 'dueAt'>,
  now: number,
): number | null {
  if (status !== 'OPEN' && status !== 'IN_PROGRESS') return null;
  const late = now - Date.parse(dueAt);
  return late < 0 ? null : Math.floor(late / DAY);
}
