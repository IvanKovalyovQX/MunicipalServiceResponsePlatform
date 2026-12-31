import { OVERDUE_THRESHOLD_RANGE } from '@msrp/contracts/overdue-threshold';

/** The percentage that a text asks for, or what is wrong with it. */
export function readPercent(text: string): number | 'REQUIRED' | 'INVALID' {
  const typed = text.trim();
  if (typed === '') return 'REQUIRED';
  if (!/^\d+$/.test(typed)) return 'INVALID';
  const percent = Number(typed);
  const { min, max } = OVERDUE_THRESHOLD_RANGE;
  return percent >= min && percent <= max ? percent : 'INVALID';
}
