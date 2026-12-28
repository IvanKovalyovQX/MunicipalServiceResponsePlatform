/* What browsers open: the built applications, the API and the storage, all over https. */
import { createReadStream, readFileSync, realpathSync, statSync } from 'node:fs';
import { createServer, request, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, sep } from 'node:path';
import { startProxy, type Proxy } from '../../e2e/browsers/proxy.ts';

export interface FrontSettings {
  /** The https ports. */
  readonly ports: Readonly<Record<'citizen' | 'portal' | 'admin' | 'storage' | 'google', number>>;
  readonly builds: Readonly<Record<'citizen' | 'portal' | 'admin', string>>;
  readonly gateway: string;
  readonly storage: string;
  /** Nothing else of the storage is passed on, above all not its administration. */
  readonly buckets: readonly string[];
  readonly google: string;
  readonly cert: string;
  readonly key: string;
}
const TYPES: Readonly<Record<string, string>> = {
  ...{ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' },
  ...{ '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' },
  ...{ '.json': 'application/json', '.woff2': 'font/woff2', '.webmanifest': 'application/json' },
};
type Handler = (incoming: IncomingMessage, outgoing: ServerResponse) => void;

/** The path without the query, or nothing when it tries to leave its place. */
function pathOf({ url = '/' }: IncomingMessage): string | undefined {
  let path: string;
  try {
    path = decodeURIComponent(url.split(/[?#]/, 1)[0] ?? '');
  } catch {
    return undefined;
  }
  const isPlain = path.startsWith('/') && !/[\\\0]|\/\/|\/\./.test(path);
  return isPlain ? path : undefined;
}

function passOn(target: string, incoming: IncomingMessage, outgoing: ServerResponse): void {
  const { hostname, port } = new URL(target);
  // The browser is on this computer, whatever address it claims.
  const headers = { ...incoming.headers, 'x-forwarded-for': '127.0.0.1' };
  const { method, url: path } = incoming;
  const inner = request({ hostname, port, method, path, headers, agent: false });
  inner.on('response', (answer) => {
    outgoing.writeHead(answer.statusCode ?? 502, answer.headers);
    answer.pipe(outgoing);
    answer.on('error', () => outgoing.destroy());
  });
  inner.on('error', () => {
    if (outgoing.headersSent) outgoing.destroy();
    else outgoing.writeHead(502).end();
  });
  outgoing.on('close', () => inner.destroy());
  incoming.pipe(inner);
}

const isFile = (path: string) => statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;

/** One built application. An address without a file belongs to its router. */
export function application(folder: string, gateway: string): Handler {
  const root = realpathSync(folder);
  return (incoming, outgoing) => {
    const path = pathOf(incoming);
    if (path === undefined) return void outgoing.writeHead(400).end();
    if (path === '/api' || path.startsWith('/api/')) return passOn(gateway, incoming, outgoing);
    if (incoming.method !== 'GET' && incoming.method !== 'HEAD') {
      return void outgoing.writeHead(405).end();
    }
    const wanted = join(root, path);
    let file = join(root, 'index.html');
    if (isFile(wanted)) {
      // A link must not lead out of the build.
      if (!realpathSync(wanted).startsWith(root + sep)) return void outgoing.writeHead(404).end();
      file = wanted;
    } else if (extname(path) !== '') return void outgoing.writeHead(404).end();
    outgoing.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      'cache-control': path.startsWith('/assets/') ? 'max-age=3600' : 'no-store',
    });
    if (incoming.method === 'HEAD') return void outgoing.end();
    createReadStream(file)
      .on('error', () => outgoing.destroy())
      .pipe(outgoing);
  };
}

export const storage =
  (target: string, buckets: readonly string[]): Handler =>
  (incoming, outgoing) => {
    const bucket = pathOf(incoming)?.split('/')[1] ?? '';
    if (buckets.includes(bucket)) passOn(target, incoming, outgoing);
    else outgoing.writeHead(403).end();
  };

export async function startFront(settings: FrontSettings): Promise<Proxy> {
  const { ports, builds, gateway } = settings;
  const behind = async (handler: Handler) => {
    const server = createServer(handler);
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject).listen(0, '127.0.0.1', resolve);
    });
    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  };
  const targets = {
    citizen: await behind(application(builds.citizen, gateway)),
    portal: await behind(application(builds.portal, gateway)),
    admin: await behind(application(builds.admin, gateway)),
    storage: await behind(storage(settings.storage, settings.buckets)),
    google: settings.google,
  };
  const names = ['citizen', 'portal', 'admin', 'storage', 'google'] as const;
  return startProxy(
    names.map((name) => ({ port: ports[name], target: targets[name] })),
    settings,
  );
}

export const readFront = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as FrontSettings;
