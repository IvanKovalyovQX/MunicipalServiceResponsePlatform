import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { City, GeoObject } from '@msrp/contracts';
import type { SubmissionRules } from '@msrp/contracts/internal';
import { CITY_A, CITY_B } from 'media-service/test-harness';
import { SNAPSHOT, SETTINGS, ROAD } from '../../src/domain/fixtures.ts';

export { CITY_A, CITY_B };
const id = (prefix: string, number: number) =>
  `${prefix.repeat(8)}-0000-4000-8000-${String(number).padStart(12, '0')}`;
export const DISTRICT = id('d', 1);
export const OTHER_DISTRICT = id('d', 2);
export const [O1, O2, OB] = [id('0', 1), id('0', 2), id('0', 3)];
/** Road surfacing and electrical problems of city A, and a category of city B. */
export const [K, KE, KB] = [id('c', 1), id('c', 2), id('c', 3)];
export const UNIT = id('e', 1);
const BBOX = [30.1, 50.1, 30.2, 50.2] as [number, number, number, number];

abstract class StandIn {
  /** `fails` answers 503, `stopped` refuses connections. */
  mode: 'answers' | 'fails' = 'answers';
  readonly calls: string[] = [];
  private server: Server | undefined;
  private port = 0;

  get url(): string {
    return `http://127.0.0.1:${this.port}`;
  }

  async start(): Promise<void> {
    const server = createServer((req, res) => {
      const url = new URL(req.url ?? '', this.url);
      this.calls.push(url.pathname);
      const found = this.mode === 'fails' ? { status: 503 } : this.answer(url, req);
      res.writeHead(found.status, { 'content-type': 'application/json' });
      res.end(JSON.stringify('body' in found ? found.body : {}));
    });
    await new Promise<void>((resolve) => server.listen(this.port, '127.0.0.1', resolve));
    this.port = (server.address() as AddressInfo).port;
    this.server = server;
  }

  async stop(): Promise<void> {
    this.server?.closeAllConnections();
    await new Promise((resolve) => (this.server ? this.server.close(resolve) : resolve(null)));
    this.server = undefined;
  }

  protected abstract answer(
    url: URL,
    req: IncomingMessage,
  ): { readonly status: number; readonly body?: object };
}

const object = (objectId: string, cityId: string, districtId: string): GeoObject => ({
  ...SNAPSHOT,
  ...{ id: objectId, cityId, districtId, status: 'ACTIVE', bbox: BBOX },
});
const city = (cityId: string): City => ({
  ...{ id: cityId, name: { uk: 'Місто', en: 'City' }, timezone: 'Europe/Kyiv', bbox: BBOX },
  tilesUrl: 'http://127.0.0.1/tiles',
});

/** The public API of geo-service, with data that a test may change. */
export class GeoStandIn extends StandIn {
  cities: City[] = [city(CITY_A), city(CITY_B)];
  readonly objects = new Map<string, GeoObject>([
    [O1, object(O1, CITY_A, DISTRICT)],
    [O2, object(O2, CITY_A, DISTRICT)],
    [OB, object(OB, CITY_B, OTHER_DISTRICT)],
  ]);

  addObject(districtId = DISTRICT): string {
    const objectId = id('0', 100 + this.objects.size);
    this.objects.set(objectId, object(objectId, CITY_A, districtId));
    return objectId;
  }
  change(objectId: string, over: Partial<GeoObject>): void {
    const known = this.objects.get(objectId);
    if (known) this.objects.set(objectId, { ...known, ...over });
  }
  readonly allCities = [...this.cities];
  publish(...cityIds: string[]): void {
    this.cities = this.allCities.filter((it) => cityIds.includes(it.id));
  }

  protected answer(url: URL) {
    if (url.pathname === '/api/v1/cities') {
      return { status: 200, body: { items: this.cities, nextCursor: null } };
    }
    const found = this.objects.get(url.pathname.replace('/api/v1/objects/', ''));
    return found && this.cities.some((it) => it.id === found.cityId)
      ? { status: 200, body: found }
      : { status: 404 };
  }
}

type Settings = Omit<SubmissionRules, 'category' | 'unitId'>;

/** The submission rules of catalog-service, with settings and routes that a test may change. */
export class CatalogStandIn extends StandIn {
  settings: Settings = { ...SETTINGS, rejectionReasons: [...SETTINGS.rejectionReasons] };
  readonly categories = new Map([
    [K, { cityId: CITY_A, name: ROAD, enabled: true }],
    [KE, { cityId: CITY_A, name: { uk: 'Електрика', en: 'Electrical' }, enabled: true }],
    [KB, { cityId: CITY_B, name: ROAD, enabled: true }],
  ]);
  /** The unit of every category and district, unless a test takes it away. */
  unitId: string | null = UNIT;
  /** For a setting that is missing or a city that was never read. */
  status = 200;
  lastToken: string | undefined;

  change(categoryId: string, over: { name?: typeof ROAD; enabled?: boolean }): void {
    const known = this.categories.get(categoryId);
    if (known) this.categories.set(categoryId, { ...known, ...over });
  }

  protected answer(url: URL, req: IncomingMessage) {
    this.lastToken = req.headers['x-msrp-service-token'] as string | undefined;
    if (this.status !== 200) return { status: this.status };
    const categoryId = url.searchParams.get('categoryId') ?? '';
    const known = this.categories.get(categoryId);
    const isOwn = known !== undefined && url.pathname.includes(known.cityId);
    const body: SubmissionRules = {
      ...this.settings,
      category: isOwn ? { id: categoryId, name: known.name, enabled: known.enabled } : null,
      unitId: isOwn ? this.unitId : null,
    };
    return { status: 200, body };
  }
}
