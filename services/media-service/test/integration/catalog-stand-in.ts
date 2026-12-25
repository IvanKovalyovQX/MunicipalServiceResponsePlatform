import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { FileLimits } from '@msrp/contracts/internal';

export const CITY_A = 'aaaaaaaa-0000-4000-8000-000000000001';
export const CITY_B = 'bbbbbbbb-0000-4000-8000-000000000002';
export const LIMITS: FileLimits = {
  published: true,
  maxPhotos: 5,
  maxPhotoBytes: 10_485_760,
  maxVideos: 1,
  maxVideoBytes: 104_857_600,
};

/** Answers like catalog-service, or fails the way a test asks for. */
export class CatalogStandIn {
  readonly cities = new Map<string, FileLimits>([
    [CITY_A, { ...LIMITS }],
    [CITY_B, { ...LIMITS }],
  ]);
  mode: 'answers' | 'hangs' | 'fails' = 'answers';
  readonly tokens: (string | undefined)[] = [];
  private server: Server | undefined;
  private port = 0;

  get url(): string {
    return `http://127.0.0.1:${this.port}`;
  }

  async start(): Promise<void> {
    const server = createServer((req, res) => {
      this.tokens.push(req.headers['x-msrp-service-token'] as string | undefined);
      if (this.mode === 'hangs') return;
      const cityId = /^\/internal\/cities\/([^/]+)\/file-limits$/.exec(req.url ?? '')?.[1] ?? '';
      const limits = this.cities.get(cityId);
      const status = this.mode === 'fails' ? 503 : limits ? 200 : 404;
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(status === 200 ? limits : {}));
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
}
