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

test('sends the method, body and chosen headers', async () => {
  const upstream = await serve((req, res) => {
    let body = '';
    req.on('data', (chunk: Buffer) => (body += chunk.toString()));
    req.on('end', () => res.end(JSON.stringify([req.method, req.headers['x-test'], body])));
  });
  const response = await upstream.send({
    ...request,
    method: 'PATCH',
    headers: { 'x-test': 'yes' },
    body: '{"locale":"en"}',
  });
  expect(JSON.parse(response.body)).toEqual(['PATCH', 'yes', '{"locale":"en"}']);
});

test('passes redirects, every cookie and Retry-After, and drops other headers', async () => {
  const upstream = await serve((_req, res) => {
    res
      .writeHead(302, {
        location: '/next',
        'retry-after': '90',
        'set-cookie': ['a=1; Expires=Thu, 24 Dec 2026 10:00:00 GMT', 'b=2'],
        'x-internal': 'secret',
      })
      .end();
  });
  const response = await upstream.send({ ...request, method: 'GET' });
  expect(response).toMatchObject({
    status: 302,
    headers: { location: '/next', 'retry-after': '90' },
    setCookie: ['a=1; Expires=Thu, 24 Dec 2026 10:00:00 GMT', 'b=2'],
  });
  expect(response.headers).not.toHaveProperty('x-internal');
});

test.each([
  [501, 'application/problem+json', 501],
  [503, 'application/problem+json', 503],
  [503, 'text/html', 502],
  [500, 'application/problem+json', 502],
])('answers %i %s with %i', async (status, type, expected) => {
  const upstream = await serve((_req, res) => {
    res.writeHead(status, { 'content-type': type }).end('{}');
  });
  const answered = await upstream.send({ ...request, method: 'POST' }).then(
    (response) => response.status,
    (error: { status: number }) => error.status,
  );
  expect(answered).toBe(expected);
});
