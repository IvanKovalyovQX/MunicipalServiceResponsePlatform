/** What a click on a tile relies on. */
export interface TileObject {
  readonly layer: string;
  readonly id: string;
  readonly area: number;
}

export interface TileProblems {
  /** Objects that nobody can select. */
  readonly missing: readonly string[];
  /** Shapes that carry the ID of another object, so a click would open the wrong one. */
  readonly mistaken: readonly string[];
}

/** Compares the objects given to the tile builder with those found in its result. */
export function checkTiles(
  given: readonly TileObject[],
  found: readonly TileObject[],
): TileProblems {
  const key = ({ layer, area }: TileObject) => `${layer} ${area}`;
  const byId = new Map(given.map((object) => [object.id, key(object)]));
  const seen = new Set(found.map(({ id }) => id));
  const mistaken = found.filter((object) => byId.get(object.id) !== key(object));
  return {
    missing: [...byId.keys()].filter((id) => !seen.has(id)),
    mistaken: [...new Set(mistaken.map(({ id }) => id))],
  };
}
