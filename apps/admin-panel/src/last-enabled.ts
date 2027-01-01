interface Entry {
  readonly id: string;
  readonly enabled: boolean;
}

/** Without this category or city residents could not report anything. */
export const isLastEnabled = (entries: readonly Entry[], id: string): boolean =>
  entries.some((it) => it.id === id && it.enabled) &&
  entries.every((it) => it.id === id || !it.enabled);
