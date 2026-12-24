import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { CityRef, LocalizedText, StaffUnit } from '@msrp/contracts';

export interface TestCity {
  readonly city: CityRef;
  readonly units: readonly StaffUnit[];
}

/** catalog-service over real HTTP, so that its client, time limit and memory are the real ones. */
export class CatalogStandIn {
  readonly token = 'catalog-token';
  /** IDs of units whose district is hidden. */
  readonly inactive = new Set<string>();
  /** IDs that the catalog has never heard of. */
  readonly unknown = new Set<string>();
  /** New names by unit ID. */
  readonly names = new Map<string, LocalizedText>();
  /** `hangs`: accepts a request and never answers, as a suspended process does. */
  mode: 'works' | 'down' | 'hangs' = 'works';
  /** Awaited before each answer. */
  beforeAnswer: () => Promise<void> = () => Promise.resolve();
  calls = 0;
  private server: Server | undefined;

  constructor(private readonly cities: readonly TestCity[]) {}

  get url(): string {
    return `http://127.0.0.1:${(this.server?.address() as AddressInfo).port}`;
  }

  async start(): Promise<void> {
    const server = createServer((req, res) => {
      void this.answer(req.url ?? '', req.headers['x-msrp-service-token'], res);
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    this.server = server;
  }

  async stop(): Promise<void> {
    this.server?.closeAllConnections();
    await new Promise((resolve) => this.server?.close(resolve));
  }

  reset(): void {
    this.inactive.clear();
    this.unknown.clear();
    this.names.clear();
    this.mode = 'works';
    this.beforeAnswer = () => Promise.resolve();
    this.calls = 0;
  }

  private async answer(path: string, token: unknown, res: ServerResponse): Promise<void> {
    this.calls += 1;
    await this.beforeAnswer();
    if (this.mode === 'down') return void res.destroy();
    if (this.mode === 'hangs') return;
    if (token !== this.token) return void res.writeHead(401).end();
    const city = this.cities.find(({ city }) => path === `/internal/cities/${city.id}/units`);
    if (!city) return void res.writeHead(404).end();
    const items = city.units
      .filter(({ id }) => !this.unknown.has(id))
      .map(({ id, districtId, name }) => {
        return { id, districtId, name: this.names.get(id) ?? name, active: !this.inactive.has(id) };
      });
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ items }));
  }
}
