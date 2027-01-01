import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { City, GeoObject } from '@msrp/contracts';
import type {
  CityFilters,
  CityUnit,
  StaffNamesRequest,
  SubmissionRules,
} from '@msrp/contracts/internal';
import { CITY_A, CITY_B } from 'media-service/test-harness';
import { SNAPSHOT, SETTINGS, ROAD } from '../../src/domain/fixtures.ts';

export { CITY_A, CITY_B };
const id = (prefix: string, number: number) =>
  `${prefix.repeat(8)}-0000-4000-8000-${String(number).padStart(12, '0')}`;
export const DISTRICT = id('d', 1);
export const OTHER_DISTRICT = id('d', 2);
export const DISTRICT_B = id('d', 3);
export const [O1, O2, OB] = [id('0', 1), id('0', 2), id('0', 3)];
/** Road surfacing and electrical problems of city A, and a category of city B. */
export const [K, KE, KB] = [id('c', 1), id('c', 2), id('c', 3)];
/** Roads and electricity of the first district, roads of the other one, and roads of city B. */
export const [UNIT, UNIT_E, UNIT_2, UNIT_B] = [id('e', 1), id('e', 2), id('e', 3), id('e', 4)];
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
      void this.reply(req, res);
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

  private async reply(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '', this.url);
    this.calls.push(url.pathname);
    let text = '';
    for await (const chunk of req) text += String(chunk);
    const body: unknown = text ? JSON.parse(text) : null;
    const found = this.mode === 'fails' ? { status: 503 } : this.answer(url, req, body);
    res.writeHead(found.status, { 'content-type': 'application/json' });
    res.end(JSON.stringify('body' in found ? found.body : {}));
  }

  protected abstract answer(
    url: URL,
    req: IncomingMessage,
    body: unknown,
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

/** The public API of geo-service and its list of every city, with data that a test may change. */
export class GeoStandIn extends StandIn {
  cities: City[] = [city(CITY_A), city(CITY_B)];
  readonly objects = new Map<string, GeoObject>([
    [O1, object(O1, CITY_A, DISTRICT)],
    [O2, object(O2, CITY_A, DISTRICT)],
    [OB, object(OB, CITY_B, DISTRICT_B)],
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
    if (url.pathname === '/internal/cities') {
      const items = this.allCities.map(({ id: cityId, name, timezone }) => {
        const published = this.cities.some((it) => it.id === cityId);
        return { id: cityId, name, timezone, enabled: published, published };
      });
      return { status: 200, body: { items } };
    }
    const found = this.objects.get(url.pathname.replace('/api/v1/objects/', ''));
    return found && this.cities.some((it) => it.id === found.cityId)
      ? { status: 200, body: found }
      : { status: 404 };
  }
}

type Settings = Omit<SubmissionRules, 'category' | 'district' | 'unitId'>;
const place = (categoryId: string, districtId: string) => `${categoryId} ${districtId}`;
const unit = (districtId: string, uk: string, en: string) => ({
  ...{ districtId, name: { uk, en }, active: true },
});

/** The internal answers of catalog-service, with data that a test may change. */
export class CatalogStandIn extends StandIn {
  settings: Settings = { ...SETTINGS, rejectionReasons: [...SETTINGS.rejectionReasons] };
  readonly categories = new Map([
    [K, { cityId: CITY_A, name: ROAD, enabled: true }],
    [KE, { cityId: CITY_A, name: { uk: 'Електрика', en: 'Electrical' }, enabled: true }],
    [KB, { cityId: CITY_B, name: ROAD, enabled: true }],
  ]);
  readonly districts = new Map([
    [DISTRICT, { cityId: CITY_A, name: SNAPSHOT.districtName }],
    [OTHER_DISTRICT, { cityId: CITY_A, name: { uk: 'Східний район', en: 'East District' } }],
    [DISTRICT_B, { cityId: CITY_B, name: { uk: 'Район Б', en: 'District B' } }],
  ]);
  readonly units = new Map([
    [UNIT, { cityId: CITY_A, ...unit(DISTRICT, 'Дороги, захід', 'Roads, west') }],
    [UNIT_E, { cityId: CITY_A, ...unit(DISTRICT, 'Електрика, захід', 'Electricity, west') }],
    [UNIT_2, { cityId: CITY_A, ...unit(OTHER_DISTRICT, 'Дороги, схід', 'Roads, east') }],
    [UNIT_B, { cityId: CITY_B, ...unit(DISTRICT_B, 'Дороги Б', 'Roads B') }],
  ]);
  private readonly routes = new Map([
    [place(K, DISTRICT), UNIT],
    [place(KE, DISTRICT), UNIT_E],
    [place(K, OTHER_DISTRICT), UNIT_2],
    [place(KB, DISTRICT_B), UNIT_B],
  ]);
  /** Switched off: no unit is found there, and everything else stays. */
  readonly offCities = new Set<string>();
  /** For a setting that is missing or a city that was never read. */
  status = 200;
  lastToken: string | undefined;

  route(categoryId: string, districtId: string, unitId: string | null): void {
    if (unitId) this.routes.set(place(categoryId, districtId), unitId);
    else this.routes.delete(place(categoryId, districtId));
  }
  change(categoryId: string, over: { name?: typeof ROAD; enabled?: boolean }): void {
    const known = this.categories.get(categoryId);
    if (known) this.categories.set(categoryId, { ...known, ...over });
  }

  protected answer(url: URL, req: IncomingMessage) {
    this.lastToken = req.headers['x-msrp-service-token'] as string | undefined;
    if (this.status !== 200) return { status: this.status };
    const cityId = url.pathname.split('/')[3] ?? '';
    const own = <T extends { cityId: string }>(all: Map<string, T>, wanted: string) => {
      const known = all.get(wanted);
      return known?.cityId === cityId ? known : undefined;
    };
    if (url.pathname.endsWith('/units')) {
      const items: CityUnit[] = [...this.units]
        .filter(([, it]) => it.cityId === cityId)
        .map(([unitId, { districtId, name, active }]) => ({
          id: unitId,
          districtId,
          name,
          active,
        }));
      return items.length > 0 ? { status: 200, body: { items } } : { status: 404 };
    }
    if (url.pathname.endsWith('/filters')) {
      const inCity = <T extends { cityId: string }>(all: Map<string, T>) =>
        [...all].filter(([, it]) => it.cityId === cityId);
      const body: CityFilters = {
        categories: inCity(this.categories).map(([itemId, { name, enabled }]) => ({
          ...{ id: itemId, name, enabled },
        })),
        districts: inCity(this.districts).map(([itemId, { name }]) => ({ id: itemId, name })),
      };
      return { status: 200, body };
    }
    const categoryId = url.searchParams.get('categoryId') ?? '';
    const districtId = url.searchParams.get('districtId') ?? '';
    const category = own(this.categories, categoryId);
    const district = own(this.districts, districtId);
    const unitId = this.routes.get(place(categoryId, districtId)) ?? '';
    const isServed = !this.offCities.has(cityId) && own(this.units, unitId)?.active === true;
    const body: SubmissionRules = {
      ...this.settings,
      category: category
        ? { id: categoryId, name: category.name, enabled: category.enabled }
        : null,
      district: district ? { id: districtId, name: district.name } : null,
      unitId: isServed ? unitId : null,
    };
    return { status: 200, body };
  }
}

/** The names that identity-service gives to complaint-service. */
export class IdentityStandIn extends StandIn {
  readonly names = new Map<string, string>();
  readonly asked: string[][] = [];
  lastToken: string | undefined;

  protected answer(_url: URL, req: IncomingMessage, body: unknown) {
    this.lastToken = req.headers['x-msrp-service-token'] as string | undefined;
    const { ids } = body as StaffNamesRequest;
    this.asked.push(ids);
    const items = ids.flatMap((it) => {
      const name = this.names.get(it);
      return name === undefined ? [] : [{ id: it, name }];
    });
    return { status: 200, body: { items } };
  }
}
