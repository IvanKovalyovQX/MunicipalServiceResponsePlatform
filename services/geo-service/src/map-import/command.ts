import type { CityConfig } from './domain/city.ts';
import { parseOverpassResponse, type OsmElement } from './domain/osm.ts';
import type { MapOrigin } from './import-city.ts';
import { ensureImported, stateOfRelease, type KnownRelease } from './import-state.ts';
import { cityLayers, downloadCity } from './overpass.ts';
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
  /** Returns the new release, or null when it only prints the report. */
  readonly importCity: (
    elements: readonly OsmElement[],
    origin: MapOrigin | null,
  ) => Promise<string | null>;
}

/** Every layer from its file, or null. Nothing is downloaded. */
async function readSaved(
  city: CityConfig,
  folder: string,
  releaseId: string,
): Promise<OsmElement[] | null> {
  const mark = await readMark(folder);
  if (mark?.cityId !== city.id || mark.releaseId !== releaseId) return null;
  try {
    return await cityLayers(city, async (layer) =>
      parseOverpassResponse(await readFile(`${folder}/${layer}.json`, 'utf8')),
    );
  } catch {
    return null;
  }
}

/**
 * The command that a person runs, and the update of a new version. A map that was published from
 * the panel is only ever replaced by its own data, or by a download that was asked for.
 */
export async function runCommand(options: CommandOptions): Promise<void> {
  const { city, name, folder, url, flags, release } = options;
  const put = async (elements: readonly OsmElement[], origin: MapOrigin | null) => {
    const releaseId = await options.importCity(elements, origin);
    if (releaseId) await writeMark(folder, { cityId: city.id, releaseId });
  };

  const ofPanel = release?.updateId ? { ...release, updateId: release.updateId } : null;
  const isAutomatic = flags.ifMissing && stateOfRelease(release) !== 'CURRENT';
  if (ofPanel && !flags.refresh && (isAutomatic || (flags.publish && !flags.ifMissing))) {
    const saved = await readSaved(city, folder, ofPanel.id);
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
