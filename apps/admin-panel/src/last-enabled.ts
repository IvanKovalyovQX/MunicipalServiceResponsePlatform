import type { AdminCategory } from '@msrp/contracts';

/** Without this category residents could not report anything (D-15). */
export const isLastEnabled = (categories: readonly AdminCategory[], id: string): boolean =>
  categories.some((it) => it.id === id && it.enabled) &&
  categories.every((it) => it.id === id || !it.enabled);
