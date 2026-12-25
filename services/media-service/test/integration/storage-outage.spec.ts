import { randomUUID } from 'node:crypto';
import { connect, createServer, type AddressInfo, type Socket } from 'node:net';
import { TcpProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { photo } from './files.ts';
import { Harness, resident, send, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
let storage: TcpProxy;
let scanner: TcpProxy;
beforeAll(async () => {
  h = await Harness.create();
  const { hostname, port } = new URL(h.settings.storage.endpoint);
  storage = await new TcpProxy({ host: hostname, port: Number(port) }).up();
  scanner = await new TcpProxy(h.settings.scanner).up();
  service = await h.running({
    settings: { scanner: { host: '127.0.0.1', port: scanner.port } },
    storage: { endpoint: `http://127.0.0.1:${storage.port}` },
  });
});
afterAll(async () => {
  await h.close();
  await Promise.all([storage.down(), scanner.down()]);
});

test('AC-44 DF-06 DF-14: storage goes away and comes back', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const actor = resident();
  const bytes = await photo('png');
  const sent = await service.ticket(actor, 'PHOTO', bytes.length);
  await send(sent, bytes);
  const ready = await h.seed(actor);
  await scanner.down();
  const waiting = await service.upload(actor, 'PHOTO', bytes);
  await storage.down();
  await scanner.up();

  expect((await service.request(actor, 'PHOTO', 1000)).status).toBe(201);
  expect((await service.complete(actor, sent.id)).status).toBe(503);
  expect((await service.remove(actor, ready)).status).toBe(204);
  await new Promise((resolve) => setTimeout(resolve, 4_000));
  expect((await service.get(actor, waiting)).body.status).toBe('PROCESSING');
  expect(await h.objectsOf(ready)).toHaveLength(2);

  await storage.up();
  await vi.waitUntil(async () => (await service.get(actor, waiting)).body.status === 'READY', {
    timeout: 30_000,
  });
  await vi.waitUntil(async () => (await h.objectsOf(ready)).length === 0, { timeout: 30_000 });
  expect((await service.complete(actor, sent.id)).status).toBe(200);
  await vi.waitUntil(async () => (await service.get(actor, sent.id)).body.status === 'READY', {
    timeout: 30_000,
  });
  vi.restoreAllMocks();
});

test('D-01: a service that starts before storage creates its buckets later', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const late = await Harness.create();
  try {
    await storage.down();
    const early = await late.running({
      storage: { endpoint: `http://127.0.0.1:${storage.port}` },
    });
    expect((await fetch(`${early.url}/health/ready`)).status).toBe(200);
    await storage.up();
    await vi.waitUntil(
      () =>
        late.objects('result').then(
          () => true,
          () => false,
        ),
      {
        timeout: 30_000,
      },
    );
    const actor = resident();
    const id = await early.upload(actor, 'PHOTO', await photo('png'));
    await vi.waitUntil(async () => (await early.get(actor, id)).body.status === 'READY', {
      timeout: 30_000,
    });
  } finally {
    await late.close();
    vi.restoreAllMocks();
  }
});

test('AC-44 NFR-06: storage that accepts connections but never answers', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const own = await Harness.create();
  const sockets = new Set<Socket>();
  let isSilent = false;
  const { hostname, port: target } = new URL(own.settings.storage.endpoint);
  const silent = createServer((socket) => {
    sockets.add(socket.on('error', () => undefined));
    if (isSilent) return;
    const upstream = connect(Number(target), hostname).on('error', () => undefined);
    socket.pipe(upstream).pipe(socket);
    sockets.add(upstream);
  });
  await new Promise<void>((resolve) => silent.listen(0, '127.0.0.1', resolve));
  const { port } = silent.address() as AddressInfo;
  try {
    const instance = await own.instance({ storage: { endpoint: `http://127.0.0.1:${port}` } });
    const actor = resident();
    const waiting = await own.seed(actor, { status: 'UPLOADING' });
    const [ready, attached] = [await own.seed(actor), await own.seed(actor)];
    const complaintId = randomUUID();
    await instance.attach(actor, [attached], complaintId);
    await own.set(attached, 'owner_id', null);
    isSilent = true;
    for (const socket of sockets) socket.destroy();
    /** The gateway gives up after 5 s, and then nobody learns what happened. */
    const inTime = async (work: () => Promise<{ status: number }>) => {
      const startedAt = Date.now();
      const { status } = await work();
      expect(Date.now() - startedAt).toBeLessThan(4_000);
      return status;
    };
    expect(await inTime(() => instance.complete(actor, waiting))).toBe(503);
    expect(await inTime(() => instance.remove(actor, ready))).toBe(204);
    expect(await inTime(() => instance.release([attached], complaintId))).toBe(204);
  } finally {
    for (const socket of sockets) socket.destroy();
    await new Promise((resolve) => silent.close(resolve));
    await own.close();
    vi.restoreAllMocks();
  }
});
