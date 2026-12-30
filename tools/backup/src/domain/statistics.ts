/** What `analytics-service` has read of the history. Null when it never ended a reading. */
export interface HistoryState {
  readonly completedAt: Date | null;
  readonly lastReadAt: Date | null;
}
/** A complaint of the restored system, or the fact about it. */
export interface StateOf {
  readonly id: string;
  /** Null for a fact that no event gave a state, or that lacks the submission. */
  readonly state: string | null;
}
export interface ClosingOf {
  readonly id: string;
  readonly resolutionNo: number;
  readonly closedAt: Date;
}
export interface Statistics {
  readonly history: HistoryState | null;
  readonly complaints: { readonly saved: readonly StateOf[]; readonly facts: readonly StateOf[] };
  readonly closings: { readonly saved: readonly ClosingOf[]; readonly facts: readonly ClosingOf[] };
}

export type Verdict =
  | { readonly kind: 'BUILDING' }
  | { readonly kind: 'AGREE'; readonly complaints: number }
  /** `INCOMPLETE`: events were refused, and nobody can tell which differences come from them. */
  | { readonly kind: 'DIFFER' | 'INCOMPLETE'; readonly ids: readonly string[] };

/** One text for each complaint: its state, and every closing with its number and time. */
function describe(states: readonly StateOf[], closings: readonly ClosingOf[]) {
  const texts = new Map<string, string[]>(states.map(({ id, state }) => [id, [state ?? '?']]));
  for (const { id, resolutionNo, closedAt } of closings) {
    const text = `${resolutionNo}@${closedAt.getTime()}`;
    // A closing without its complaint counts as differing, also when both sides have it.
    texts.set(id, [...(texts.get(id) ?? ['none']), text]);
  }
  return texts;
}

export function compareStatistics({ history, complaints, closings }: Statistics): Verdict {
  if (!history?.lastReadAt && !history?.completedAt) return { kind: 'BUILDING' };
  const saved = describe(complaints.saved, closings.saved);
  const facts = describe(complaints.facts, closings.facts);
  const ids = [...new Set([...saved.keys(), ...facts.keys()])].filter((id) => {
    const [one, other] = [saved.get(id), facts.get(id)];
    return !one || !other || one[0] === 'none' || one.toSorted().join() !== other.toSorted().join();
  });
  if (!history.completedAt) return { kind: 'INCOMPLETE', ids };
  return ids.length > 0
    ? { kind: 'DIFFER', ids }
    : { kind: 'AGREE', complaints: complaints.saved.length };
}
