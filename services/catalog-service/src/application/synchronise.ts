import { describeError, type Clock, type SafeError } from '@msrp/service-kit';
import { IncompleteReadError, isSuccessful } from '../domain/published.ts';
import type { PublishedCities, WriterLock } from './catalog.ts';

type Failure =
  | { readonly reason: string; readonly status?: number }
  | { readonly reason: 'ERROR'; readonly error: SafeError };

/** What one run did. Holds IDs, counts and kinds of errors only, so it can be logged as it is. */
export interface RunOutcome {
  readonly outcome: 'APPLIED' | 'FAILED' | 'SKIPPED';
  readonly cities?: number;
  readonly applied?: number;
  /** Without a city ID: the city list itself, or the database. */
  readonly failures?: readonly (Failure & { readonly cityId?: string })[];
}

const describe = (error: unknown): Failure =>
  error instanceof IncompleteReadError
    ? { reason: error.reason, ...(error.status === undefined ? {} : { status: error.status }) }
    : { reason: 'ERROR', error: describeError(error) };

/**
 * One run (DF-02 to DF-04). A city whose districts were not read completely stays as it is, and
 * the others are still applied. Never throws.
 */
export async function synchronise(
  published: PublishedCities,
  lock: WriterLock,
  clock: Clock,
): Promise<RunOutcome> {
  const failures: (Failure & { cityId?: string })[] = [];
  let cities = 0;
  let applied = 0;
  let isApplied = false;
  try {
    const hasRun = await lock.exclusively(async (writer) => {
      const cityIds = await published.cityIds();
      cities = cityIds.length;
      await writer.applyCityList(cityIds);
      for (const cityId of cityIds) {
        try {
          await writer.applyCity(cityId, await published.districts(cityId), clock.now());
          applied += 1;
        } catch (error) {
          failures.push({ cityId, ...describe(error) });
        }
      }
      if (isSuccessful({ cities, applied })) {
        await writer.markSynced(clock.now());
        isApplied = true;
      }
    });
    if (!hasRun) return { outcome: 'SKIPPED' };
  } catch (error) {
    isApplied = false;
    failures.push(describe(error));
  }
  return {
    outcome: isApplied ? 'APPLIED' : 'FAILED',
    cities,
    applied,
    ...(failures.length > 0 ? { failures } : {}),
  };
}
