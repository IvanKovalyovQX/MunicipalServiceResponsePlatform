import { readFileSync } from 'node:fs';
import { request, STATUS_CODES, type IncomingMessage } from 'node:http';
import { createServer, type Server } from 'node:https';
import type { AddressInfo, Socket } from 'node:net';
import type { Duplex } from 'node:stream';

export interface Route {
  /** 0 takes a free port. */
  readonly port: number;
  /** An http address on this computer. */
  readonly target: string;
}
export interface Proxy {
  readonly ports: readonly number[];
  readonly close: () => Promise<void>;
}
/** The test stack has known passwords, so nobody but this computer may reach it. */
const LOOPBACK = ['127.0.0.1', '::1'];

/** The request as it came. `Host` stays, because the signature of a storage link covers it. */
const passOn = (target: string, { method, url, headers }: IncomingMessage) => {
  const { hostname, port } = new URL(target);
  return request({ hostname, port, method, path: url, headers, agent: false });
};

function serve(target: string, tls: { cert: Buffer; key: Buffer }): Server {
  const server = createServer(tls, (incoming, outgoing) => {
    const inner = passOn(target, incoming);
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
  });
  // The development server of Vite talks to its pages over a WebSocket.
  server.on('upgrade', (incoming: IncomingMessage, outer: Duplex) => {
    const inner = passOn(target, incoming);
    inner.on('upgrade', (answer, socket, head) => {
      const lines = [`HTTP/1.1 101 ${STATUS_CODES[101]}`];
      for (let at = 0; at < answer.rawHeaders.length; at += 2)
        lines.push(`${answer.rawHeaders[at]}: ${answer.rawHeaders[at + 1]}`);
      outer.write(`${lines.join('\r\n')}\r\n\r\n`);
      outer.write(head);
      socket.pipe(outer).pipe(socket);
      socket.on('error', () => outer.destroy());
      outer.on('error', () => socket.destroy());
      outer.on('close', () => socket.destroy());
    });
    inner.on('response', () => outer.destroy());
    inner.on('error', () => outer.destroy());
    inner.end();
  });
  return server;
}

function listen(server: Server, port: number, host: string): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once('error', (error: NodeJS.ErrnoException) => {
      const isTaken = error.code === 'EADDRINUSE';
      reject(isTaken ? new Error(`port ${port} is taken by another program`) : error);
    });
    server.listen(port, host, () => resolve((server.address() as AddressInfo).port));
  });
}

/** Shows http servers of this computer over https. All routes work, or none is left open. */
export async function startProxy(
  routes: readonly Route[],
  files: { readonly cert: string; readonly key: string },
): Promise<Proxy> {
  const tls = { cert: readFileSync(files.cert), key: readFileSync(files.key) };
  const servers: Server[] = [];
  const sockets = new Set<Socket>();
  const close = async () => {
    const closed = servers
      .filter((server) => server.listening)
      .map((server) => new Promise((resolve) => server.close(resolve)));
    for (const socket of sockets) socket.destroy();
    await Promise.all(closed);
  };
  try {
    const ports: number[] = [];
    for (const { port, target } of routes) {
      let taken = port;
      for (const host of LOOPBACK) {
        const server = serve(target, tls);
        server.on('connection', (socket: Socket) => {
          sockets.add(socket);
          socket.on('close', () => sockets.delete(socket));
        });
        servers.push(server);
        taken = await listen(server, taken, host);
      }
      ports.push(taken);
    }
    return { ports, close };
  } catch (error) {
    await close();
    throw error;
  }
}
