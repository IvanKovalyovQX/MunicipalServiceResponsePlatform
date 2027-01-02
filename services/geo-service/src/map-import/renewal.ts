import { describeError } from '@msrp/service-kit';
import type pg from 'pg';
import { MAP_DATA_VERSION } from '../domain/map.ts';
import { readSaved } from './command.ts';
import type { CityConfig } from './domain/city.ts';
import type { OsmElement } from './domain/osm.ts';
import type { MapOrigin } from './import-city.ts';
import { writeMark } from './saved-data.ts';

/** A city added in the panel, with the map that residents have now. */
export interface PanelCity extends CityConfig {
  readonly releaseId: string;
  /** Set when that release only changed borders: the one whose data it shows. */
  readonly dataReleaseId?: string | null;
  readonly origin: MapOrigin;
}

const OUTDATED = `SELECT c.id, c.name, c.timezone, c.osm_relation_id::float8 AS "osmRelationId",
    c.osm_district_level AS "districtAdminLevel", r.id AS "releaseId",
    jsonb_build_object('updateId', r.update_id) AS origin, r.data_date AS "dataDate",
    r.data_release_id AS "dataReleaseId"
  FROM city c
  JOIN LATERAL (
    SELECT id, data_version, update_id, data_date, data_release_id FROM map_release WHERE city_id = c.id
    ORDER BY published_at DESC LIMIT 1
  ) r ON true
  WHERE c.osm_download_name IS NULL AND c.osm_relation_id IS NOT NULL
    AND r.update_id IS NOT NULL AND r.data_version < $1`;
type Row = Omit<PanelCity, 'origin'> & {
  readonly origin: { readonly updateId: string };
  readonly dataDate: Date | null;
};
const toCity = ({ origin, dataDate, ...city }: Row): PanelCity => ({
  ...city,
  origin: { ...origin, dataDate },
});

/** Open, waiting and disabled ones. A city without a map, or with one of the command, is not here. */
export async function outdatedPanelCities(db: pg.ClientBase): Promise<PanelCity[]> {
  const { rows } = await db.query<Row>(`${OUTDATED} ORDER BY c.name ->> 'en', c.id`, [
    MAP_DATA_VERSION,
  ]);
  return rows.map(toCity);
}

/** Null when its map is current by now. */
export async function outdatedPanelCity(
  db: pg.ClientBase,
  cityId: string,
): Promise<PanelCity | null> {
  const { rows } = await db.query<Row>(`${OUTDATED} AND c.id = $2`, [MAP_DATA_VERSION, cityId]);
  return rows[0] ? toCity(rows[0]) : null;
}

export interface RenewalOptions {
  readonly list: () => Promise<readonly PanelCity[]>;
  /** As it is now: another run or an admin may have renewed it meanwhile. */
  readonly find: (cityId: string) => Promise<PanelCity | null>;
  readonly folderOf: (cityId: string) => string;
  /** With a connection of its own, so that a lost one is the loss of one city only. */
  readonly importCity: (city: PanelCity, elements: readonly OsmElement[]) => Promise<string>;
}

const messageOf = (error: unknown) =>
  error instanceof Error && error.message ? error.message : describeError(error).type;

/**
 * ADM-01: after a version that needs newer map data, publishes the saved data of every city added
 * in the panel again. Nothing is ever downloaded here. What fails is the loss of one city: its map
 * stays, and the next one is handled.
 */
export async function renewPanelCities(options: RenewalOptions): Promise<void> {
  const cities = await options.list();
  if (cities.length === 0) {
    console.log('No map of a city added in the panel needs an update.');
    return;
  }
  const results: boolean[] = [];
  for (const { id, name } of cities) {
    console.log(`${name.en}: updating the published map from its saved data`);
    const warning = await renew(id).catch(
      (error: unknown) =>
        `was not updated (${messageOf(error)}). Search in this city does not work. Repeat with ` +
        'pnpm map:import --panel-cities, or update its map in the admin panel.',
    );
    const isOutdated = warning !== null && (await stillOutdated(id));
    if (isOutdated) console.warn(`WARNING: ${name.en} ${warning}`);
    results.push(!isOutdated);
  }
  const renewed = results.filter(Boolean).length;
  console.log(
    `Cities added in the panel: ${renewed} updated, ${results.length - renewed} not updated`,
  );

  /** Returns what to warn about, or null. */
  async function renew(cityId: string): Promise<string | null> {
    const city = await options.find(cityId);
    if (!city) return null;
    const folder = options.folderOf(cityId);
    const elements = await readSaved(city, folder, city.dataReleaseId ?? city.releaseId);
    if (!elements) {
      return (
        'was not updated. The data of its map is not saved here, or is not enough for this ' +
        'version. Search in this city does not work until a platform admin updates its map in ' +
        'the admin panel ("Map update").'
      );
    }
    const releaseId = await options.importCity(city, elements);
    await writeMark(folder, { cityId, releaseId }).catch((error: unknown) => {
      console.warn(
        `WARNING: ${city.name.en} was updated, but its data was not saved ` +
          `(${describeError(error).type}). Update its map in the admin panel before the next version.`,
      );
    });
    return null;
  }

  /** Nobody knows it without the database, and then the warning is better. */
  async function stillOutdated(cityId: string): Promise<boolean> {
    return options.find(cityId).then(
      (city) => city !== null,
      () => true,
    );
  }
}
