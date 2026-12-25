import { ProblemError } from '@msrp/service-kit';
import { logError } from '../application/log.ts';
import { unavailable } from '../application/problems.ts';

/** The database or storage failed: a 503, which callers may repeat. */
export function answer<T>(work: Promise<T>): Promise<T> {
  return work.catch((error: unknown) => {
    if (error instanceof ProblemError) throw error;
    logError('request failed', error);
    throw unavailable();
  });
}
