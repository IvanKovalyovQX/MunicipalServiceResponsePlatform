import { describeError, type Clock, type SafeError } from '@msrp/service-kit';
import { IncompleteReadError, isSuccessful, type PreparedCity } from '../domain/published.ts';
import type { CatalogWriter, PublishedCities, WriterLock } from './catalog.ts';

type Failure =
  | { readonly reason: string; readonly status?: number }
  | { readonly reason: 'ERROR'; readonly error: SafeError };

/** Without a city ID: the list itself, or the database. */
type RunFailure = Failure & {
  readonly cityId?: string;
  /** About the cities that wait to be opened. It decides nothing about the open ones. */
  readonly prepared?: true;
};

/** What one run did. Holds IDs, counts and kinds of errors only, so it can be logged as it is. */
export interface RunOutcome {
  readonly outcome: 'APPLIED' | 'FAILED' | 'SKIPPED';
  readonly cities?: number;
  readonly applied?: number;
  /** Cities that wait to be opened. Absent when there is none. */
  readonly prepared?: number;
  readonly failures?: readonly RunFailure[];
}

const describe = (error: unknown): Failure =>
  error instanceof IncompleteReadError
    ? { reason: error.reason, ...(error.status === undefined ? {} : { status: error.status }) }
    : { reason: 'ERROR', error: describeError(error) };

async function attempt<T>(work: Promise<T>, onFailure: (failure: Failure) => void) {
  try {
    return await work;
  } catch (error) {
    onFailure(describe(error));
    return undefined;
  }
}

/** How many were applied. A failed one stays as it was. */
async function applyPrepared(
  writer: CatalogWriter,
  { prepared, cityIds }: { prepared: readonly PreparedCity[]; cityIds: readonly string[] },
  { clock, failures }: { clock: Clock; failures: RunFailure[] },
): Promise<number> {
  let applied = 0;
  for (const city of prepared) {
    // Open by now: the public list was read later.
    if (cityIds.includes(city.id)) continue;
    const work = writer.applyPreparedCity(city, clock.now()).then(() => true);
    const isApplied = await attempt(work, (failure) =>
      failures.push({ cityId: city.id, prepared: true, ...failure }),
    );
    if (isApplied) applied += 1;
  }
  await attempt(writer.keepPrepared([...cityIds, ...prepared.map(({ id }) => id)]), (failure) =>
    failures.push({ prepared: true, ...failure }),
  );
  return applied;
}

/**
 * One run (DF-02 to DF-04). A city whose districts were not read completely stays as it is, and
 * the others are still applied. Never throws.
 *
 * The cities that wait to be opened are read first: one that is opened meanwhile is then on both
 * lists, never on none. Nothing that fails about them changes the rest of the run.
 */
export async function synchronise(
  published: PublishedCities,
  lock: WriterLock,
  clock: Clock,
): Promise<RunOutcome> {
  const failures: RunFailure[] = [];
  let waiting = 0;
  let cities = 0;
  let applied = 0;
  let isApplied = false;
  try {
    const hasRun = await lock.exclusively(async (writer) => {
      const prepared = await attempt(published.preparedCities(), (failure) =>
        failures.push({ prepared: true, ...failure }),
      );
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
      if (prepared) {
        waiting = await applyPrepared(writer, { prepared, cityIds }, { clock, failures });
      }
    });
    if (!hasRun) return { outcome: 'SKIPPED' };
  } catch (error) {
    failures.push(describe(error));
  }
  return {
    outcome: isApplied ? 'APPLIED' : 'FAILED',
    cities,
    applied,
    ...(waiting > 0 ? { prepared: waiting } : {}),
    ...(failures.length > 0 ? { failures } : {}),
  };
}
