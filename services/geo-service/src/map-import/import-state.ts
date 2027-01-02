import { MAP_DATA_VERSION } from '../domain/map.ts';
import type { CityIdentity } from './domain/city.ts';

export type PublishedState = 'CURRENT' | 'OUTDATED' | 'MISSING';

/** The map that residents have now. */
export interface KnownRelease {
  readonly id: string;
  readonly dataVersion: number;
  /** Set when its data came from an update in the panel. */
  readonly updateId: string | null;
  readonly dataDate: Date | null;
  /** Set when it only changed borders: the release whose data it shows. */
  readonly dataReleaseId?: string | null;
}

/** Outdated means published by an importer that did not write everything the services now need. */
export function stateOfRelease(release: KnownRelease | null): PublishedState {
  if (!release) return 'MISSING';
  return release.dataVersion >= MAP_DATA_VERSION ? 'CURRENT' : 'OUTDATED';
}

/**
 * Imports a city unless its published data is current. If an update fails, the old map stays in
 * use, so the failure is reported and does not stop the caller. A first import must succeed.
 */
export async function ensureImported(
  { name }: CityIdentity,
  state: PublishedState,
  { repeat, work }: { repeat: string; work: () => Promise<void> },
): Promise<void> {
  if (state === 'CURRENT') {
    console.log(`${name.en}: the published map is up to date`);
    return;
  }
  if (state === 'MISSING') {
    console.log(`${name.en}: importing the map for the first time`);
    return work();
  }
  console.log(
    `${name.en}: updating the published map, because this version needs new data (search and object names)`,
  );
  try {
    await work();
  } catch (error) {
    console.warn(
      `WARNING: ${name.en} was not updated (${error instanceof Error ? error.message : 'unknown error'}).\n` +
        `The previous map stays in use, but search in this city does not work. Repeat with: ${repeat}`,
    );
  }
}
