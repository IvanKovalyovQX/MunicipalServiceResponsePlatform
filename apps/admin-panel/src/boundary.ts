import type { BoundaryDraft, Outline, Position } from '@msrp/contracts';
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

/** Nobody knows whether it was stored: the answer was lost, or the server failed. */
export const mayBeStored = (failure: unknown) =>
  !(failure instanceof ApiError) || failure.status >= 500;

/** The saved draft or the published map is not the one that the changes began from. */
export const isConflict = (failure: unknown) =>
  isChanged(failure) ||
  (failure instanceof ApiError &&
    failure.status === 409 &&
    failure.errors.some(({ field }) => field === 'base' || field === 'draft'));

/** What is wrong with one district, and where, when that is known. */
export interface WrongShape {
  readonly districtId: string;
  readonly kind: 'crosses' | 'notArea';
  readonly place?: Position;
}
export type Refusal =
  | { readonly kind: 'tooLarge' | 'failed' | 'noAnswer' | 'mapChanged' }
  | { readonly kind: 'shapes'; readonly shapes: readonly WrongShape[] }
  | { readonly kind: 'other'; readonly failure: unknown };

/** Why a draft was not saved. */
export function refusalOf(failure: unknown): Refusal {
  if (!(failure instanceof ApiError)) return { kind: 'failed' };
  const { status, errors } = failure;
  if (status === 502 || status === 503) return { kind: 'failed' };
  const isLong = errors.some(
    ({ field, reason }) => field === 'districts.points' && reason === 'TOO_LONG',
  );
  if (status === 413 || (status === 400 && isLong)) return { kind: 'tooLarge' };
  const shapes = errors.flatMap(({ districtId, reason, place }): WrongShape[] => {
    if (!districtId) return [];
    const kind = reason === 'SELF_INTERSECTION' ? 'crosses' : 'notArea';
    return [{ districtId, kind, ...(place && { place }) }];
  });
  if (status === 400 && shapes.length > 0) return { kind: 'shapes', shapes };
  return { kind: 'other', failure };
}

/** A point as an area that can be marked on the map, about a metre wide. */
export function areaAround([x, y]: Position): Outline {
  const [dx, dy] = [0.000_01, 0.000_005];
  const ring: Position[] = [
    [x - dx, y - dy],
    [x + dx, y - dy],
    [x + dx, y + dy],
    [x - dx, y + dy],
    [x - dx, y - dy],
  ];
  return { type: 'MultiPolygon', coordinates: [[ring]] };
}

/** With the decimal mark of the language. */
export const formatDegrees = (value: number, locale: string) =>
  new Intl.NumberFormat(locale, {
    ...{ minimumFractionDigits: 7, maximumFractionDigits: 7 },
  }).format(value);

/** Typed with a comma or a point, in either language. Nothing when it is not such a number. */
export function toDegrees(text: string, limit: number): number | undefined {
  const plain = text.trim().replace(',', '.').replace('\u2212', '-');
  if (!/^-?\d+(\.\d+)?$/.test(plain)) return undefined;
  const value = Number(plain);
  return Math.abs(value) <= limit ? value : undefined;
}
