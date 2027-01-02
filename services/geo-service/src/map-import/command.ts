import { BoundaryTaken } from './boundary.ts';
import type { CityConfig, KeptBorder } from './domain/city.ts';
import { parseOverpassResponse, type OsmElement } from './domain/osm.ts';
import type { MapOrigin } from './import-city.ts';
import { ensureImported, stateOfRelease, type KnownRelease } from './import-state.ts';
import { cityLayers, downloadCity, isKeptLayer } from './overpass.ts';
import { readMark, removeMark, writeMark } from './saved-data.ts';
import { readFile } from 'node:fs/promises';

export interface CommandOptions {
  readonly city: CityConfig;
  /** That of the city file and of the folder with the download. */
  readonly name: string;
  readonly folder: string;
  readonly url: string;
  readonly flags: {
    readonly publish: boolean;
    readonly refresh: boolean;
    readonly ifMissing: boolean;
  };
  readonly release: KnownRelease | null;
  /** Rejects with `BoundaryTaken` when another city has the boundary of a city without a map. */
  readonly checkBoundary: () => Promise<void>;
  /** Returns the new release, or null when it only prints the report. */
  readonly importCity: (
    elements: readonly OsmElement[],
    origin: MapOrigin | null,
  ) => Promise<string | null>;
}

/** Every layer from its file, or null. Nothing is downloaded. */
export async function readSaved(
  city: CityConfig,
  folder: string,
  releaseId: string,
): Promise<OsmElement[] | null> {
  const mark = await readMark(folder);
  if (mark?.cityId !== city.id || mark.releaseId !== releaseId) return null;
  try {
    return await cityLayers(city, async (layer) => {
      const text = await readFile(`${folder}/${layer}.json`, 'utf8').catch((error: unknown) => {
        if (isKeptLayer(layer) && (error as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw error;
      });
      return text === null ? [] : parseOverpassResponse(text);
    });
  } catch {
    return null;
  }
}

/**
 * The command that a person runs, and the update of a new version. A map that was published from
 * the panel is only ever replaced by its own data, or by a download that was asked for.
 */
export async function runCommand(options: CommandOptions): Promise<void> {
  try {
    // Before anything is downloaded.
    await options.checkBoundary();
    await importOrUpdate(options);
  } catch (error) {
    // The start of an installation goes on without this city.
    if (!options.flags.ifMissing || !(error instanceof BoundaryTaken)) throw error;
    console.warn(`WARNING: ${error.message}`);
  }
}

const warnOfMissing = ({ name }: KeptBorder) =>
  console.warn(
    `WARNING: the map service did not answer about the edited district ${name.en} (${name.uk}). ` +
      'The map is updated from the saved data. Buildings that only this request gives are missing until the next update.',
  );

async function importOrUpdate(options: CommandOptions): Promise<void> {
  const { city, name, folder, url, flags, release } = options;
  const put = async (elements: readonly OsmElement[], origin: MapOrigin | null) => {
    const releaseId = await options.importCity(elements, origin);
    if (releaseId) await writeMark(folder, { cityId: city.id, releaseId });
  };

  const ofPanel = release?.updateId ? { ...release, updateId: release.updateId } : null;
  const isAutomatic = flags.ifMissing && stateOfRelease(release) !== 'CURRENT';
  if (ofPanel && !flags.refresh && (isAutomatic || (flags.publish && !flags.ifMissing))) {
    const saved = await readSaved(city, folder, ofPanel.dataReleaseId ?? ofPanel.id);
    const reason =
      'The published map comes from the admin panel and its data is not saved here. ' +
      `Update the map in the admin panel, or run pnpm map:import ${name} --publish --refresh.`;
    if (!saved && !flags.ifMissing) throw new Error(reason);
    if (!saved) {
      console.warn(`WARNING: ${city.name.en} was not updated. ${reason}`);
      return;
    }
    const origin = { updateId: ofPanel.updateId, dataDate: ofPanel.dataDate };
    return start(() => put(saved, origin));
  }
  return start(async () => {
    const elements = await downloadCity(city, {
      ...{ url, cacheDir: folder, refresh: flags.refresh },
      // From here on the folder holds more than the data of a release.
      beforeDownload: () => removeMark(folder),
      // Without this update search would not work, so a map from the saved data is better.
      ...(isAutomatic && release && { onKeptMissing: warnOfMissing }),
    });
    await put(elements, null);
  });

  async function start(work: () => Promise<void>): Promise<void> {
    if (flags.ifMissing) {
      const repeat = `pnpm map:import ${name} --publish`;
      await ensureImported(city, stateOfRelease(release), { repeat, work });
      return;
    }
    console.log(`Importing ${city.name.en}`);
    await work();
  }
}
