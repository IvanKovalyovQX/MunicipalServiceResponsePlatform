import 'reflect-metadata';
import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import { onTestFinished } from 'vitest';
import { createGatewayApp } from '../../src/app.ts';
import { HttpUpstream } from '../../src/upstream.ts';

export const ORIGIN = 'http://localhost:5173';
export const RESIDENT = '__Host-msrp_resident=resident-token';
export const CITY = '11111111-1111-4111-8111-111111111111';
const MAP_PATHS = ['/api/v1/cities', `/api/v1/cities/${CITY}/districts`];

export interface Reply {
  readonly status: number;
  readonly type?: string;
  readonly body?: object;
  readonly headers?: Record<string, string>;
}

/** A stand-in for a service on a real port. */
export async function serve(listener: RequestListener): Promise<string> {
  const server = createServer(listener);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

export const answer = (reply: (path: string) => Reply) =>
  serve((req, res) => {
    const { status, type, body = {}, headers } = reply(req.url ?? '');
    res.writeHead(status, { 'content-type': type ?? 'application/json', ...headers });
    res.end(JSON.stringify(body));
  });

/** An address where nothing listens. */
export async function closedAddress(): Promise<string> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  return `http://127.0.0.1:${port}`;
}

const emptyPages = () => answer(() => ({ status: 200, body: { items: [], nextCursor: null } }));

export async function startGateway(
  identityUrl: string,
  trustedProxyHops = 0,
  catalogUrl?: string,
  mediaUrl?: string,
  complaintUrl?: string,
) {
  const app = await createGatewayApp(
    new HttpUpstream(await emptyPages()),
    {
      upstream: new HttpUpstream(identityUrl),
      serviceToken: 'gateway-credential',
      allowedOrigins: [ORIGIN],
      trustedProxyHops,
    },
    {
      upstream: new HttpUpstream(catalogUrl ?? (await emptyPages())),
      serviceToken: 'catalog-credential',
    },
    {
      upstream: new HttpUpstream(mediaUrl ?? (await emptyPages())),
      serviceToken: 'media-credential',
    },
    {
      upstream: new HttpUpstream(complaintUrl ?? (await emptyPages())),
      serviceToken: 'complaint-credential',
    },
  );
  await app.listen(0, '127.0.0.1');
  onTestFinished(() => app.close());
  const base = await app.getUrl();
  const get = (path: string, headers: Record<string, string> = {}) =>
    fetch(base + path, { headers });
  return {
    get,
    post: (path: string, headers: Record<string, string>, body: string) =>
      fetch(base + path, {
        ...{ method: 'POST', body },
        headers: {
          ...{ origin: ORIGIN, 'x-msrp-csrf': '1', 'content-type': 'application/json' },
          ...headers,
        },
      }),
    mapStatuses: () => Promise.all(MAP_PATHS.map(async (path) => (await get(path)).status)),
    signIn: (headers: Record<string, string> = {}) =>
      fetch(`${base}/api/v1/auth/login`, {
        method: 'POST',
        headers: {
          origin: ORIGIN,
          'x-msrp-csrf': '1',
          'content-type': 'application/json',
          ...headers,
        },
        body: '{}',
      }),
  };
}
