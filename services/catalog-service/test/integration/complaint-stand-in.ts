import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

type Answer = (res: ServerResponse) => void;
export const says =
  (status: number, body: string): Answer =>
  (res) =>
    res.writeHead(status, { 'content-type': 'application/json' }).end(body);

/** The internal answer of complaint-service about a category, over real HTTP. */
export class ComplaintStandIn {
  readonly used = new Set<string>();
  readonly asked: string[] = [];
  lastToken: string | undefined;
  /** Instead of the normal answer. */
  fault: Answer | null = null;
  /** Awaited before each answer. */
  beforeAnswer: () => Promise<void> = () => Promise.resolve();
  private server: Server | undefined;
  private port = 0;

  get url(): string {
    return `http://127.0.0.1:${this.port}`;
  }

  async start(): Promise<void> {
    const server = createServer((req, res) => void this.answer(req, res));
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

  private async answer(req: IncomingMessage, res: ServerResponse): Promise<void> {
    this.lastToken = req.headers['x-msrp-service-token'] as string | undefined;
    const id = /^\/internal\/categories\/([^/]+)\/complaints$/.exec(req.url ?? '')?.[1] ?? '';
    this.asked.push(id);
    await this.beforeAnswer();
    const answer = this.fault ?? says(200, JSON.stringify({ hasComplaints: this.used.has(id) }));
    answer(res);
  }
}
