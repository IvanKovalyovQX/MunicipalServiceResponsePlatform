/* For tests: a small server that answers as it is told, and healthy figures. */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { COMPLAINTS, type MapResult } from './judge.ts';
import type { Figures } from './measure.ts';

export type Answer = (request: IncomingMessage, response: ServerResponse, count: number) => void;
export const json =
  (body: unknown, status = 200): Answer =>
  (_, response) => {
    response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body));
  };

export async function standIn(answer: Answer) {
  let count = 0;
  const server = createServer((request, response) => answer(request, response, ++count));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    ...{ port, url: `http://127.0.0.1:${port}` },
    requests: () => count,
    close: () => {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(resolve));
    },
  };
}

export const healthy = (name: string, change: Partial<Figures> = {}): Figures => ({
  ...{ name, requests: 200, errors: 0, p50: 5, p95: 20, max: 30 },
  ...change,
});
export const healthyMap = (change: Partial<MapResult> = {}): MapResult => ({
  profile: '4g',
  probes: { page: 1060, worker: 1060, fastest: 889 },
  districts: Array.from({ length: 10 }, (_, index) => ({
    name: `District ${index + 1}`,
    loads: Array.from({ length: 5 }, () => ({ drawn: 1500, moved: 2000, kB: 900 })),
  })),
  ...change,
});
export const ENOUGH = COMPLAINTS;
