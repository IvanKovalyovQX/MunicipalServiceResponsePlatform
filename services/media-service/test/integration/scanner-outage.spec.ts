import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { photo } from './files.ts';
import { Harness, resident, type Instance } from './harness.ts';
import { OwnScanner } from './own-scanner.ts';

let h: Harness;
let service: Instance;
let scanner: OwnScanner;
beforeAll(async () => {
  h = await Harness.create();
  scanner = await OwnScanner.start();
  service = await h.running({ settings: { scanner: { host: '127.0.0.1', port: scanner.port } } });
});
afterAll(async () => {
  await h.close();
  await scanner.remove();
});

test.each([
  ['stopped', () => scanner.stop(), () => scanner.startAgain()],
  ['suspended', () => scanner.suspend(), () => scanner.resume()],
])('AC-36 DF-06 NFR-06: files wait while the scanner is %s', async (_name, stop, restore) => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const actor = resident();
  await stop();
  const id = await service.upload(actor, 'PHOTO', await photo('png'));
  expect((await service.attach(actor, [id], randomUUID())).status).toBe(200);
  // More than three retry intervals of one second.
  for (let second = 0; second < 5; second++) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    expect((await service.get(actor, id)).body.status).toBe('PROCESSING');
  }
  expect((await service.request(actor, 'PHOTO', 1000)).status).toBe(201);
  expect((await fetch(`${service.url}/health/ready`)).status).toBe(200);
  expect(await h.row(id)).not.toMatchObject({ attempts: 3 });
  await restore();
  await vi.waitUntil(async () => (await service.get(actor, id)).body.status === 'READY', {
    timeout: 30_000,
  });
  const events = (await h.events()).filter(({ payload }) => JSON.stringify(payload).includes(id));
  expect(events).toMatchObject([{ type: 'media.ready.v1' }]);
  vi.restoreAllMocks();
});
