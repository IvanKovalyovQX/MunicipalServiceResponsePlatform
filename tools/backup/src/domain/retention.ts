const DAY_MS = 24 * 60 * 60 * 1000;

export interface StoredSet {
  readonly name: string;
  readonly takenAt: Date;
}

/** Exactly at the limit a set is still kept. */
export const isExpired = (takenAt: Date, now: Date, days: number): boolean =>
  now.getTime() - takenAt.getTime() > days * DAY_MS;

/**
 * Which sets go: those past the limit that are older than the newest good one. `isGood` tells
 * whether a set has passed the check and all its files are still intact. It is asked from the
 * newest set on and only as long as needed, because it reads every file.
 */
export async function setsToRemove<T extends StoredSet>(
  sets: readonly T[],
  { now, days }: { readonly now: Date; readonly days: number },
  isGood: (set: T) => Promise<boolean>,
): Promise<{ readonly remove: T[]; readonly keptOld: T[] }> {
  const newestFirst = [...sets].sort((a, b) => b.takenAt.getTime() - a.takenAt.getTime());
  const old = newestFirst.filter((set) => isExpired(set.takenAt, now, days));
  if (old.length === 0) return { remove: [], keptOld: [] };
  let good: T | undefined;
  for (const set of newestFirst) {
    // A set dated in the future comes from a wrong clock. It must not decide about the others.
    if (set.takenAt > now || !(await isGood(set))) continue;
    good = set;
    break;
  }
  const isOlder = (set: T) => good !== undefined && set.takenAt < good.takenAt;
  return { remove: old.filter(isOlder), keptOld: old.filter((set) => !isOlder(set)) };
}

/** Stored files that no kept set lists. Without all manifests nobody can say, so none goes. */
export function filesToRemove(
  stored: readonly string[],
  keptManifests: readonly ({ readonly files: readonly { storedName: string }[] } | null)[],
): string[] {
  const needed = new Set<string>();
  for (const manifest of keptManifests) {
    if (!manifest) return [];
    for (const { storedName } of manifest.files) needed.add(storedName);
  }
  return stored.filter((name) => !needed.has(name));
}
