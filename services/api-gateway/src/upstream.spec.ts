import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, test } from 'vitest';
import { HttpUpstream } from './upstream.ts';

let server: Server | undefined;
afterEach(() => server?.close());

async function serve(listener: RequestListener): Promise<HttpUpstream> {
  const started = createServer(listener);
  server = started;
  await new Promise<void>((resolve) => started.listen(0, '127.0.0.1', resolve));
  return new HttpUpstream(`http://127.0.0.1:${(started.address() as AddressInfo).port}`);
}
const request = { path: '/api/v1/cities', query: '?limit=5', correlationId: 'abc' };

test('forwards the path, query and correlation ID', async () => {
  const upstream = await serve((req, res) => {
    res.end(JSON.stringify([req.url, req.headers['x-correlation-id']]));
  });
  const response = await upstream.get(request);
  expect(JSON.parse(response.body)).toEqual(['/api/v1/cities?limit=5', 'abc']);
});

test('passes client errors through unchanged', async () => {
  const upstream = await serve((_req, res) => {
    res.writeHead(404, { 'content-type': 'application/problem+json' }).end('{"code":"NOT_FOUND"}');
  });
  expect(await upstream.get(request)).toEqual({
    status: 404,
    contentType: 'application/problem+json',
    body: '{"code":"NOT_FOUND"}',
  });
});

test('hides upstream server errors', async () => {
  const upstream = await serve((_req, res) => {
    res.writeHead(500).end('stack trace');
  });
  await expect(upstream.get(request)).rejects.toMatchObject({
    status: 502,
    code: 'UPSTREAM_UNAVAILABLE',
  });
});

test('reports an unreachable service', async () => {
  await expect(new HttpUpstream('http://127.0.0.1:1').get(request)).rejects.toMatchObject({
    status: 502,
  });
});
