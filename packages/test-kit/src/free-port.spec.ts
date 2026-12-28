import { once } from 'node:events';
import { createServer, type AddressInfo } from 'node:net';
import { expect, test } from 'vitest';
import { freePort } from './free-port.ts';

const listener = async (host: string, port = 0) => {
  const server = createServer().listen(port, host);
  await once(server, 'listening');
  return { server, port: (server.address() as AddressInfo).port };
};

test.each(['127.0.0.1', '::'])(
  'a port on which somebody listens at %s is not given',
  async (host) => {
    const { server, port } = await listener(host);
    // The only port of the range.
    await expect(freePort(port, port + 1)).rejects.toThrow('No free port');
    // The one before it needs it for a second instance.
    await expect(freePort(port - 1, port)).rejects.toThrow('No free port');
    server.close();
    await once(server, 'close');
  },
);

test('a free port is given and can be used', async () => {
  const port = await freePort(40_000, 49_000);
  expect(port).toBeGreaterThanOrEqual(40_000);
  expect(port).toBeLessThan(49_000);
  const { server } = await listener('127.0.0.1', port);
  server.close();
});
