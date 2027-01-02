import type { BoundaryDraft } from '@msrp/contracts';
import { ApiError } from '@msrp/ui/http';

/** What the page says about overlaps and gaps. "None" only when the server has looked for them. */
export type Checked =
  | { readonly kind: 'out-of-date' }
  | { readonly kind: 'not-checked' }
  | { readonly kind: 'none' }
  | { readonly kind: 'some'; readonly isCut: boolean };

export function checkedOf({ state, problems }: BoundaryDraft): Checked {
  if (state === 'OUT_OF_DATE') return { kind: 'out-of-date' };
  if (!problems) return { kind: 'not-checked' };
  const { total, items } = problems;
  return total === 0 ? { kind: 'none' } : { kind: 'some', isCut: total > items.length };
}

/** Somebody changed the draft after it was read, or a first try has worked unseen. */
export const isChanged = (failure: unknown) =>
  failure instanceof ApiError && failure.code === 'VERSION_CONFLICT';

/** The city has no published map yet. */
export const hasNoMap = (failure: unknown) =>
  failure instanceof ApiError &&
  failure.status === 409 &&
  failure.errors.some(({ field }) => field === 'map');

export type DiscardResult = 'done' | 'gone' | 'changed';

/** What to say after a discard, from what was read again. Nothing when that could not be read. */
export function resultOf(
  wasRefused: boolean,
  now: BoundaryDraft | undefined,
): DiscardResult | undefined {
  if (!wasRefused) return 'done';
  return now && (now.state === 'NONE' ? 'gone' : 'changed');
}
