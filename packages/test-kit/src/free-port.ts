import { randomInt } from 'node:crypto';
import { createServer } from 'node:net';

const isFreeOn = (port: number, host: string) =>
  new Promise<boolean>((resolve) => {
    const server = createServer();
    server.once('error', () => resolve(false));
    server.listen({ port, host, exclusive: true }, () => server.close(() => resolve(true)));
  });

/** Both, because a program may listen on one of them only and would get the requests. */
async function isFree(port: number): Promise<boolean> {
  return (await isFreeOn(port, '127.0.0.1')) && (await isFreeOn(port, '::'));
}

/**
 * A random port from `from` up to `to` that nobody listens on, and neither on the next one, which
 * a second instance takes. Choose the range below 49152: macOS gives out the ports from there on.
 */
export async function freePort(from: number, to: number): Promise<number> {
  for (let round = 0; round < 50; round++) {
    const port = randomInt(from, to);
    if ((await isFree(port)) && (await isFree(port + 1))) return port;
  }
  throw new Error(`No free port from ${from} to ${to}`);
}
