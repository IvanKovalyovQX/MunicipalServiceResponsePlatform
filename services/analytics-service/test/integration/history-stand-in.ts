import { generateKeyPairSync } from 'node:crypto';
import { once } from 'node:events';
import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { SERVICE_TOKEN_HEADER } from '@msrp/service-kit';

export const TOKEN = 'analytics-history-token';

const { publicKey } = generateKeyPairSync('ed25519');
/** What the program needs for reading the figures. Nobody signs with this key. */
export const readerSettings = (url: string) => ({
  ...{ GEO_SERVICE_URL: url, ANALYTICS_GATEWAY_TOKEN: 'analytics-gateway-token' },
  GEO_ANALYTICS_TOKEN: 'analytics-geo-token',
  ...{ CATALOG_SERVICE_URL: url, CATALOG_ANALYTICS_TOKEN: 'analytics-catalog-token' },
  ASSERTION_PUBLIC_KEY: publicKey.export({ format: 'der', type: 'spki' }).toString('base64'),
});

/** In place of complaint-service. Pages are served by event ID, as the real one does. */
export class HistoryStandIn {
  events: readonly { readonly eventId: string }[] = [];
  /** Smaller than asked for, so that a short history has several pages. */
  pageSize = 500;
  requests = 0;
  mostAtOnce = 0;
  private open = 0;
  private port = 0;
  private server: Server | undefined;
  private hold: { readonly page: number; readonly reached: () => void } | undefined;
  private release: (() => void) | undefined;

  get url(): string {
    return `http://127.0.0.1:${this.port}`;
  }

  async up(): Promise<void> {
    const server = createServer((request, response) => {
      const { searchParams, pathname } = new URL(request.url ?? '/', this.url);
      if (pathname !== '/internal/events/complaints') return void response.writeHead(404).end();
      if (request.headers[SERVICE_TOKEN_HEADER] !== TOKEN) {
        return void response.writeHead(401).end();
      }
      this.open += 1;
      this.mostAtOnce = Math.max(this.mostAtOnce, this.open);
      response.on('close', () => (this.open -= 1));
      void this.answer(response, searchParams.get('after') ?? '');
    });
    server.listen(this.port, '127.0.0.1');
    await once(server, 'listening');
    this.port = (server.address() as AddressInfo).port;
    this.server = server;
  }

  /** Refuses connections. `up` opens the same port again. */
  async down(): Promise<void> {
    const { server } = this;
    if (!server) return;
    this.server = undefined;
    server.closeAllConnections();
    server.close();
    await once(server, 'close');
  }

  /** The request for this page (from 1) waits. Resolves when it has arrived. */
  holdPage(page: number): { arrived: Promise<void>; release: () => void } {
    this.requests = 0;
    const arrived = new Promise<void>((resolve) => (this.hold = { page, reached: resolve }));
    return { arrived, release: () => this.release?.() };
  }

  private async answer(response: ServerResponse, after: string): Promise<void> {
    this.requests += 1;
    // What the page holds is decided before the wait, as when an answer is slow on its way.
    const left = [...this.events]
      .sort((one, other) => (one.eventId < other.eventId ? -1 : 1))
      .filter(({ eventId }) => eventId > after);
    const events = left.slice(0, this.pageSize);
    const next = left.length > events.length ? events.at(-1)?.eventId : null;
    if (this.hold?.page === this.requests) {
      const { reached } = this.hold;
      this.hold = undefined;
      await new Promise<void>((resolve) => {
        this.release = resolve;
        reached();
      });
    }
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify({ events, next }));
  }
}
