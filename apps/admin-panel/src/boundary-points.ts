import type { OutlinedDistrict, Position } from '@msrp/contracts';
import {
  besideIn,
  isSamePlace,
  joinSides,
  keyOf,
  metresBetween,
  ownersOf,
  pointsOf,
  rounded,
  sidesAt,
  withInserted,
  withRemoved,
} from './boundary-shape.ts';
import {
  carried,
  choosePoint,
  ownersIn,
  stepTo,
  type Added,
  type Shown,
  type Work,
} from './boundary-work.ts';

/** ADM-02: points that are added, removed and joined, always for every district that has them. */

const withAdded = (added: Added, ids: readonly string[], keys: readonly string[]): Added => {
  const result = new Map(added);
  for (const id of ids) result.set(id, new Set([...(added.get(id) ?? []), ...keys]));
  return result;
};
/** One step, after which this point is chosen. The part is widened when the point is not in it. */
const withStep = (work: Work, now: Shown, at: Position): Work =>
  work.choice ? choosePoint(stepTo(work, now, work.choice), at) : work;

export type AddResult =
  { readonly kind: 'added'; readonly work: Work } | { readonly kind: 'noRoom' };
/**
 * A point in the middle of the side from the chosen one to the next. It is only shown until it is
 * moved: the border is still the same.
 */
export function addAfter(work: Work): AddResult {
  const { choice, districts, added } = work;
  const own = districts.find(({ districtId }) => districtId === choice?.districtId);
  const beside = choice && own && besideIn(own.outline, choice.at);
  if (!beside) return { kind: 'noRoom' };
  const [from, to] = [choice.at, beside.after];
  const middle = rounded([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]);
  if (ownersIn(districts, middle).length > 0) return { kind: 'noRoom' };
  const changed = districts.map((it) => {
    const outline = withInserted(it.outline, [from, to], middle);
    return pointsOf(outline).has(keyOf(middle)) ? { ...it, outline } : it;
  });
  const owners = ownersOf(changed, middle).map(({ districtId }) => districtId);
  const now = { districts: changed, added: withAdded(added, owners, [keyOf(middle)]) };
  return { kind: 'added', work: withStep(work, now, middle) };
}

export type RemoveResult =
  { readonly kind: 'removed'; readonly work: Work } | { readonly kind: 'meet' | 'tooFew' };
/** Takes the chosen point out of every ring. The one before it is chosen then. */
export function remove(work: Work): RemoveResult {
  const { choice, districts, added } = work;
  const own = districts.find(({ districtId }) => districtId === choice?.districtId);
  const beside = choice && own && besideIn(own.outline, choice.at);
  // With a third side the two districts beside it would be torn apart.
  if (!beside || sidesAt(districts, choice.at).length > 2) return { kind: 'meet' };
  const owners = ownersIn(districts, choice.at);
  const changed: OutlinedDistrict[] = [];
  for (const it of districts) {
    const outline = owners.includes(it.districtId)
      ? withRemoved(it.outline, choice.at)
      : it.outline;
    if (!outline) return { kind: 'tooFew' };
    changed.push(outline === it.outline ? it : { ...it, outline });
  }
  return { kind: 'removed', work: withStep(work, { districts: changed, added }, beside.before) };
}

/** To a decimetre: a written position is not exact to the centimetre, and 100 m must be 100 m. */
const metresTo = (from: Position, to: Position) => Math.round(metresBetween(from, to) * 10) / 10;
/** In metres. Borders further apart are brought nearer first. */
const NEAR = 100;
export interface Target {
  readonly at: Position;
  readonly metres: number;
  readonly districts: readonly OutlinedDistrict[];
}
/** The nearest point that no district of the chosen point has. */
export function targetOf({ choice, districts }: Work): Target | undefined {
  if (!choice) return undefined;
  const owners = ownersIn(districts, choice.at);
  let best: { readonly at: Position; readonly metres: number } | undefined;
  for (const { districtId, outline } of districts) {
    if (owners.includes(districtId)) continue;
    for (const at of pointsOf(outline).values()) {
      const metres = metresTo(choice.at, at);
      if (metres > NEAR || (best && metres >= best.metres)) continue;
      if (!ownersIn(districts, at).some((id) => owners.includes(id))) best = { at, metres };
    }
  }
  return best && { ...best, districts: ownersOf(districts, best.at) };
}

/** Moves the chosen point onto the target that was agreed to, or nothing when that has gone. */
export function joinTo(work: Work, wanted: Position): Work | undefined {
  const target = targetOf(work);
  if (!work.choice || !target || !isSamePlace(target.at, wanted)) return undefined;
  const moved = carried(work.districts, work.choice.at, target.at);
  // A point of a neighbour may lie on the new side: otherwise its next move would open a gap.
  const { districts, added } = joinSides(moved);
  let all = work.added;
  for (const [id, keys] of added) all = withAdded(all, [id], [...keys]);
  return withStep(work, { districts, added: all }, target.at);
}
