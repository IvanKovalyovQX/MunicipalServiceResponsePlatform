import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { HttpFaultProxy } from './http-fault-proxy.ts';

let target: Server;
let proxy: HttpFaultProxy;
/** What the dependency really received. */
let received: string[];

beforeEach(async () => {
  received = [];
  target = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk: Buffer) => (body += chunk.toString()));
    req.on('end', () => {
      received.push(`${req.method} ${req.url} ${String(req.headers['x-token'])} ${body}`);
      res.writeHead(201, { 'content-type': 'application/json', 'retry-after': '7' });
      res.end('{"ok":true}');
    });
  });
  await new Promise<void>((resolve) => target.listen(0, '127.0.0.1', resolve));
  const { port } = target.address() as AddressInfo;
  proxy = await new HttpFaultProxy(`http://127.0.0.1:${port}`).up();
});
afterEach(async () => {
  await proxy.down();
  target.closeAllConnections();
  await new Promise((resolve) => target.close(resolve));
});

const post = (path = '/attach?x=1', signal?: AbortSignal) =>
  fetch(`${proxy.url}${path}`, {
    method: 'POST',
    headers: { 'x-token': 'secret' },
    body: 'data',
    signal,
  });

test('passes a call and its answer unchanged and records it', async () => {
  const response = await post();
  expect(response.status).toBe(201);
  expect(response.headers.get('retry-after')).toBe('7');
  expect(await response.json()).toEqual({ ok: true });
  expect(received).toEqual(['POST /attach?x=1 secret data']);
  expect(proxy.callsTo('/attach')).toEqual([
    { method: 'POST', path: '/attach', body: 'data', status: 201 },
  ]);
});

test('a held request reaches the target only after its release', async () => {
  const gate = proxy.holdRequest('/attach');
  const answer = post();
  await gate.arrived();
  expect(received).toEqual([]);
  expect((await post('/other')).status).toBe(201);
  gate.release();
  expect((await answer).status).toBe(201);
  expect(received).toHaveLength(2);
});

test('a discarded request never reaches the target', async () => {
  const gate = proxy.holdRequest('/attach');
  const answer = post();
  await gate.arrived();
  gate.discard();
  await expect(answer).rejects.toThrow();
  expect(received).toEqual([]);
});

test('a held request is still forwarded after its caller has given up', async () => {
  const gate = proxy.holdRequest('/attach');
  const caller = new AbortController();
  const answer = post('/attach', caller.signal);
  await gate.arrived();
  caller.abort();
  await expect(answer).rejects.toThrow();
  gate.release();
  await expect.poll(() => received).toEqual(['POST /attach secret data']);
});

test('a held answer comes after the target has done the work', async () => {
  const gate = proxy.holdAnswer('/attach');
  const answer = post();
  await gate.arrived();
  expect(received).toHaveLength(1);
  gate.release();
  expect((await answer).status).toBe(201);
});

test('a dropped answer breaks the connection once', async () => {
  proxy.dropAnswer('/attach');
  await expect(post()).rejects.toThrow();
  expect(received).toHaveLength(1);
  expect((await post()).status).toBe(201);
});

test('one gate can hold several calls until all have arrived', async () => {
  const gate = proxy.holdRequest('/attach', 3);
  const answers = [post(), post(), post()];
  await gate.arrived(3);
  expect(received).toEqual([]);
  gate.release();
  const responses = await Promise.all(answers);
  expect(responses.map(({ status }) => status)).toEqual([201, 201, 201]);
});

test('a gate that nothing reaches fails', async () => {
  const gate = proxy.holdRequest('/attach');
  await expect(gate.arrived(1, 50)).rejects.toThrow('request /attach: 0 of 1 calls arrived');
});

test('a delay applies until it is cleared', async () => {
  proxy.delayRequest('', 80);
  const started = performance.now();
  await post();
  expect(performance.now() - started).toBeGreaterThan(70);
  proxy.clear();
  const again = performance.now();
  await post();
  expect(performance.now() - again).toBeLessThan(70);
});

test('a stopped proxy refuses calls and comes back on the same port', async () => {
  const { port } = proxy;
  await proxy.down();
  await expect(post()).rejects.toThrow();
  await proxy.up();
  expect(proxy.port).toBe(port);
  expect((await post()).status).toBe(201);
});

test('answers a path itself until it is cleared, and leaves the others alone', async () => {
  proxy.answer('/attach', 503);
  expect((await post()).status).toBe(503);
  expect(received).toEqual([]);
  expect((await post('/other')).status).toBe(201);
  expect(proxy.callsTo('/attach')).toMatchObject([{ status: 503 }]);
  proxy.clear();
  expect((await post()).status).toBe(201);
  expect(received).toHaveLength(2);
});
