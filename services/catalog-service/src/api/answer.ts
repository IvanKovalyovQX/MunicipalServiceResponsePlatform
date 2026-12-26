import { describeError, ProblemError } from '@msrp/service-kit';
import type { Refusal } from '../application/catalog.ts';
import { badRequest, cityNotFound, unavailable } from '../application/problems.ts';

const REFUSALS: Record<Refusal, () => ProblemError> = {
  UNKNOWN_CITY: cityNotFound,
  UNKNOWN_CURSOR: () => badRequest('cursor is not valid'),
  NOT_READY: unavailable,
};

/** A refusal keeps its meaning. A failed read or write is a 503, which callers may repeat. */
export async function answer<T>(work: Promise<T | Refusal>): Promise<Exclude<T, Refusal>> {
  const found = await work.catch((error: unknown) => {
    if (error instanceof ProblemError) throw error;
    const service = 'catalog-service';
    console.error(JSON.stringify({ service, level: 'error', error: describeError(error) }));
    throw unavailable();
  });
  if (typeof found === 'string') throw REFUSALS[found as Refusal]();
  return found as Exclude<T, Refusal>;
}
