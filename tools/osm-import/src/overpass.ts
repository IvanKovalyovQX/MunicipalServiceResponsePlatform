import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import type { CityConfig } from './domain/city.ts';
import { AREA_LEISURE, ROAD_WIDTH_METRES } from './domain/features.ts';
import { parseOverpassResponse, type OsmElement } from './domain/osm.ts';

const ATTEMPTS = 10;
const RETRY_STATUS = new Set([429, 502, 503, 504]);
const areaOf = (relationId: number) => `area(${3_600_000_000 + relationId})->.k;`;

async function request(url: string, query: string): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    let failure: string;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'user-agent': 'msrp-osm-import' },
        body: new URLSearchParams({ data: `[out:json][timeout:180];${query}` }),
        signal: AbortSignal.timeout(240_000),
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
    await delay(Math.min(attempt * 10, 60) * 1_000);
  }
}

/** Downloads a city layer by layer. Finished layers are cached, so a failed run can resume. */
export async function downloadCity(
  city: CityConfig,
  options: { url: string; cacheDir: string; refresh: boolean },
): Promise<OsmElement[]> {
  await mkdir(options.cacheDir, { recursive: true });

  const layer = async (name: string, query: string): Promise<OsmElement[]> => {
    const file = `${options.cacheDir}/${name}.json`;
    if (!options.refresh) {
      const cached = await readFile(file, 'utf8').catch(() => null);
      if (cached) return parseOverpassResponse(cached);
    }
    console.log(`  downloading ${name}`);
    const text = await request(options.url, query);
    // Renaming is atomic, so an interrupted write is never taken for a finished layer.
    await writeFile(`${file}.part`, text);
    await rename(`${file}.part`, file);
    return parseOverpassResponse(text);
  };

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
  return elements;
}
