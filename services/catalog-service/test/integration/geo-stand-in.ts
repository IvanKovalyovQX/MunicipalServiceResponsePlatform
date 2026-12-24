import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { LocalizedText } from '@msrp/contracts';

export interface GeoDistrict {
  readonly id: string;
  name: LocalizedText;
}
export interface GeoCity {
  readonly id: string;
  districts: GeoDistrict[];
}
/** Answers instead of the normal page, for example with an error or never. */
export type Fault = (res: ServerResponse) => void;

const answerWith =
  (status: number, body: string): Fault =>
  (res) =>
    res.writeHead(status, { 'content-type': 'application/json' }).end(body);
export const FAULTS = {
  status500: answerWith(500, '{}'),
  notFound: answerWith(404, '{}'),
  notJson: answerWith(200, '<html>'),
  wrongShape: answerWith(200, '{"items":[{"id":1}],"nextCursor":null}'),
  noCursor: answerWith(200, '{"items":[]}'),
  redirect: (res) => res.writeHead(302, { location: 'http://127.0.0.1:1/' }).end(),
  hangs: () => undefined,
  breaks: (res) => res.destroy(),
} satisfies Record<string, Fault>;

/** The public city and district lists of geo-service, over real HTTP and in small pages. */
export class GeoStandIn {
  cities: GeoCity[] = [];
  pageSize = 2;
  readonly requests: string[] = [];
  /** By path and page number, for example `/cities#2`. */
  readonly faults = new Map<string, Fault>();
  /** Awaited before each answer. */
  beforeAnswer: (path: string) => Promise<void> = () => Promise.resolve();
  private server: Server | undefined;
  private port = 0;

  get url(): string {
    return `http://127.0.0.1:${this.port}`;
  }

  async start(): Promise<void> {
    const server = createServer((req, res) => void this.answer(req.url ?? '', res));
    await new Promise<void>((resolve) => server.listen(this.port, '127.0.0.1', resolve));
    this.port = (server.address() as AddressInfo).port;
    this.server = server;
  }

  async stop(): Promise<void> {
    const server = this.server;
    this.server = undefined;
    if (!server) return;
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }

  private async answer(address: string, res: ServerResponse): Promise<void> {
    const url = new URL(address, 'http://geo.test');
    const path = url.pathname.replace('/api/v1', '');
    this.requests.push(path);
    await this.beforeAnswer(path);
    const page = Number(url.searchParams.get('cursor') ?? '1');
    const fault = this.faults.get(`${path}#${page}`);
    if (fault) return fault(res);
    const city = this.cities.find(({ id }) => path === `/cities/${id}/districts`);
    const rows = path === '/cities' ? this.cities.map(({ id }) => ({ id })) : city?.districts;
    if (!rows) return FAULTS.notFound(res);
    const end = page * this.pageSize;
    const body = {
      items: rows.slice(end - this.pageSize, end),
      nextCursor: rows.length > end ? String(page + 1) : null,
    };
    answerWith(200, JSON.stringify(body))(res);
  }
}
