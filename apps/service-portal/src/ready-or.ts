import type { Loadable } from '@msrp/ui/app';

/** What is known so far. */
export const readyOr = <T>(value: Loadable<T> | undefined, other: T): T =>
  value?.status === 'ready' ? value.data : other;
