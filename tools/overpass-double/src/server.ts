import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

/**
 * A stand-in for the Overpass server of OpenStreetMap, for tests only. It answers the queries of a
 * map import with what a test has set, and it says which of them it got. It is not part of any
 * production start and never asks another server.
 */
export interface CityData {
  /** `osm3s.timestamp_osm_base` of every answer. Without it the data has no date. */
  readonly date?: string;
  readonly districts: readonly unknown[];
  readonly streets: readonly unknown[];
  readonly areas: readonly unknown[];
  /** By the relation of the district. One that is not named has no buildings. */
  readonly buildings: Readonly<Record<string, readonly unknown[]>>;
  /** Of the boundary of the city. Without them it is not in the answer. */
  readonly tags?: Readonly<Record<string, string>>;
  /** What is answered instead. */
  readonly failure?: { readonly status: number; readonly body: string; readonly location?: string };
  /** Layers wait until other data is set for the city. */
  readonly isHeld?: boolean;
}

export type Layer = 'districts' | 'streets' | 'areas' | 'buildings' | 'tags';
export interface SeenRequest {
  readonly path: string;
  readonly relation: number | null;
  readonly layer: Layer | null;
  /** The caller went away before it had an answer. */
  isCutOff: boolean;
}

const AREA_OF_RELATION = 3_600_000_000;
const LAYERS: readonly (readonly [Layer, string])[] = [
  ['districts', '[boundary=administrative]'],
  ['streets', '[highway~'],
  ['areas', '[leisure~'],
  ['buildings', '[building]'],
];

async function readBody(req: IncomingMessage): Promise<string> {
  let body = '';
  for await (const chunk of req.setEncoding('utf8')) body += String(chunk);
  return body;
}
const sendJson = (res: ServerResponse, value: unknown, status = 200) =>
  res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value));

export function createOverpassDouble(): Server {
  const cities = new Map<number, CityData>();
  const seen: SeenRequest[] = [];
  let released: (() => void)[] = [];

  const cityOf = (relation: number) => {
    const own = cities.get(relation);
    if (own) return own;
    return [...cities.values()].find(({ buildings }) => String(relation) in buildings);
  };

  async function answer(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const query = new URLSearchParams(await readBody(req)).get('data') ?? '';
    const area = Number(/area\((\d+)\)/.exec(query)?.[1]);
    const named = /rel\((\d+)\);out tags;$/.exec(query)?.[1];
    const layer = named ? 'tags' : (LAYERS.find(([, sign]) => query.includes(sign))?.[0] ?? null);
    const ofArea = area > AREA_OF_RELATION ? area - AREA_OF_RELATION : null;
    const relation = named ? Number(named) : ofArea;
    const request: SeenRequest = { path: req.url ?? '', relation, layer, isCutOff: false };
    seen.push(request);
    res.on('close', () => {
      request.isCutOff = !res.writableFinished;
    });
    if (relation === null || layer === null) {
      sendJson(res, { error: 'unknown query' }, 400);
      return;
    }
    while (layer !== 'tags' && cityOf(relation)?.isHeld && !request.isCutOff) {
      await new Promise<void>((resolve) => {
        released.push(resolve);
        res.on('close', resolve);
      });
    }
    if (request.isCutOff) return;
    const city = cityOf(relation);
    if (!city) {
      sendJson(res, { error: 'unknown area' }, 400);
      return;
    }
    if (city.failure) {
      const { status, body, location } = city.failure;
      res.writeHead(status, { ...(location && { location }) }).end(body);
      return;
    }
    const ofLayer = () => {
      if (layer === 'buildings') return city.buildings[String(relation)];
      if (layer !== 'tags') return city[layer];
      // As the real server with `out tags`: no members and no outline.
      return city.tags && [{ type: 'relation', id: relation, tags: city.tags }];
    };
    const elements = ofLayer();
    const osm3s = { ...(city.date && { timestamp_osm_base: city.date }) };
    sendJson(res, { version: 0.6, osm3s, elements: elements ?? [] });
  }

  async function control(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (req.method === 'GET') {
      sendJson(res, seen);
      return;
    }
    const relation = Number(req.url?.split('/').at(-1));
    cities.set(relation, JSON.parse(await readBody(req)) as CityData);
    for (const release of released) release();
    released = [];
    sendJson(res, {});
  }

  return createServer((req, res) => {
    const isControl = req.url?.startsWith('/control/');
    (isControl ? control(req, res) : answer(req, res)).catch(() => res.destroy());
  });
}
