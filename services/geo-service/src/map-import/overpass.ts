import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import type { CityConfig, CitySource, KeptBorder } from './domain/city.ts';
import { AREA_LEISURE, ROAD_WIDTH_METRES } from './domain/features.ts';
import { parseOverpassResponse, type OsmElement } from './domain/osm.ts';

export const ATTEMPTS = 10;
export const RETRY_STATUS = new Set([429, 502, 503, 504]);
const areaOf = (relationId: number) => `area(${3_600_000_000 + relationId})->.k;`;

/** The pause after a failed attempt. */
export const pauseMs = (attempt: number) => Math.min(attempt * 10, 60) * 1_000;
export const queryBody = (query: string) =>
  new URLSearchParams({ data: `[out:json][timeout:180];${query}` });
export const USER_AGENT = { 'user-agent': 'msrp-osm-import' };
export const ATTEMPT_MS = 240_000;

async function request(url: string, query: string): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    let failure: string;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: USER_AGENT,
        body: queryBody(query),
        signal: AbortSignal.timeout(ATTEMPT_MS),
      });
      const text = await res.text();
      if (res.ok) {
        parseOverpassResponse(text);
        return text;
      }
      failure = `HTTP ${res.status}`;
      if (!RETRY_STATUS.has(res.status)) attempt = ATTEMPTS;
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
    }
    if (attempt >= ATTEMPTS) throw new Error(`Overpass request failed: ${failure}`);
    console.log(`  Overpass: ${failure}, retrying`);
    await delay(pauseMs(attempt));
  }
}

/** Downloads a city layer by layer. Finished layers are cached, so a failed run can resume. */
export async function downloadCity(
  city: CityConfig,
  options: {
    url: string;
    cacheDir: string;
    refresh: boolean;
    /** Called before the folder gets anything new. */
    beforeDownload?: () => Promise<void>;
    /**
     * Allows a saved download without the buildings of kept borders, when only they are missing and
     * the source does not answer. Called for each of them.
     */
    onKeptMissing?: (border: KeptBorder) => void;
  },
): Promise<OsmElement[]> {
  await mkdir(options.cacheDir, { recursive: true });

  const kept = new Map(city.keptBorders?.map((it) => [keptLayer(it), it]));
  let isOnlyKeptMissing = true;
  let isSourceSilent = false;
  const layer = async (name: string, query: string): Promise<OsmElement[]> => {
    const border = kept.get(name);
    const file = `${options.cacheDir}/${name}.json`;
    if (!options.refresh) {
      const cached = await readFile(file, 'utf8').catch(() => null);
      if (cached) return parseOverpassResponse(cached);
    }
    isOnlyKeptMissing &&= border !== undefined;
    const { onKeptMissing } = options;
    const goOn =
      isOnlyKeptMissing && border && onKeptMissing ? () => onKeptMissing(border) : undefined;
    // Its attempts take minutes, so it is not asked about every border.
    if (goOn && isSourceSilent) {
      goOn();
      return [];
    }
    await options.beforeDownload?.();
    console.log(`  downloading ${name}`);
    let text: string;
    try {
      text = await request(options.url, query);
    } catch (error) {
      if (!goOn) throw error;
      isSourceSilent = true;
      goOn();
      return [];
    }
    // Renaming is atomic, so an interrupted write is never taken for a finished layer.
    await writeFile(`${file}.part`, text);
    await rename(`${file}.part`, file);
    return parseOverpassResponse(text);
  };

  return cityLayers(city, layer);
}

/** Only the tags of the boundary of a city, for its name. */
export const boundaryQuery = (relationId: number) => `rel(${relationId});out tags;`;

/** A saved download can be older than the edit of the borders. Then it has no such layer. */
export const isKeptLayer = (name: string) => name.startsWith('kept-');
const keptLayer = ({ districtId }: KeptBorder) => `kept-${districtId}`;
const insideOf = ({ rings }: KeptBorder) => {
  const parts = rings.map((ring) => {
    const places = ring.map(([lon, lat]) => `${lat} ${lon}`).join(' ');
    return `way(area.k)[building](poly:"${places}");rel(area.k)[building][type=multipolygon](poly:"${places}");`;
  });
  return `(${parts.join('')});out body geom;`;
};

/** Asks for the layers of a city one after another. The districts come first. */
export async function cityLayers(
  city: CitySource,
  layer: (name: string, query: string) => Promise<OsmElement[]>,
): Promise<OsmElement[]> {
  const area = areaOf(city.osmRelationId);
  const roads = Object.keys(ROAD_WIDTH_METRES).join('|');
  const leisure = AREA_LEISURE.join('|');

  const districts = await layer(
    'districts',
    `${area}rel(area.k)[boundary=administrative][admin_level=${city.districtAdminLevel}];out body geom;`,
  );
  const elements = [...districts];
  const add = async (name: string, query: string) => {
    for (const element of await layer(name, query)) elements.push(element);
  };
  await add('streets', `${area}way(area.k)[highway~"^(${roads})$"];out body geom;`);
  await add(
    'areas',
    `${area}(wr(area.k)[leisure~"^(${leisure})$"];wr(area.k)[place=square];` +
      `node(area.k)[highway=bus_stop];node(area.k)[railway=tram_stop];);out body geom;`,
  );
  // One request for all buildings of a large city would exceed the public server's limits.
  for (const { id } of districts) {
    await add(
      `buildings-${id}`,
      `${areaOf(id)}(way(area.k)[building];rel(area.k)[building][type=multipolygon];);out body geom;`,
    );
  }
  for (const border of city.keptBorders ?? []) {
    await add(keptLayer(border), `${area}${insideOf(border)}`);
  }
  return elements;
}
