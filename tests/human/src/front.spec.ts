import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, request, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { afterAll, expect, test } from 'vitest';
import { application, storage } from './front.ts';
import { newFolder } from './stand-ins.ts';

const closing: (() => void)[] = [];
afterAll(() => closing.forEach((close) => close()));
async function serve(handler: RequestListener): Promise<string> {
  const server = createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  closing.push(() => server.close());
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
/** The path goes out as it is: `fetch` would tidy it up. */
const ask = (base: string, path: string, headers = {}, method = 'GET') =>
  new Promise<{ status: number | undefined; text: string }>((resolve, reject) => {
    const { hostname, port } = new URL(base);
    request({ hostname, port, path, headers, method, agent: false }, (answer) => {
      let text = '';
      answer.setEncoding('utf8').on('data', (part: string) => (text += part));
      answer.on('end', () => resolve({ status: answer.statusCode, text }));
    })
      .on('error', reject)
      .end();
  });
const echo = () =>
  serve(({ url, headers }, answer) => {
    answer.end(JSON.stringify({ url, from: headers['x-forwarded-for'], host: headers.host }));
  });

const outside = newFolder();
writeFileSync(join(outside, 'secret.txt'), 'outside');
const build = join(outside, 'build');
mkdirSync(join(build, 'assets'), { recursive: true });
writeFileSync(join(build, 'index.html'), 'the page');
writeFileSync(join(build, 'assets/app.js'), 'the script');
writeFileSync(join(build, '.hidden'), 'hidden');
symlinkSync(join(outside, 'secret.txt'), join(build, 'link.txt'));

test('AC-01: files, and the page for an address of its router', async () => {
  const base = await serve(application(build, await echo()));
  expect(await ask(base, '/')).toEqual({ status: 200, text: 'the page' });
  expect(await ask(base, '/complaints/12?tab=1')).toEqual({ status: 200, text: 'the page' });
  expect(await ask(base, '/assets/app.js')).toEqual({ status: 200, text: 'the script' });
  expect((await ask(base, '/assets/gone.js')).status).toBe(404);
  expect((await ask(base, '/', {}, 'POST')).status).toBe(405);
});

test.each([
  ...['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/assets/../../secret.txt'],
  ...['/.hidden', '/%2ehidden', '/link.txt', '//etc/passwd', '/%5c..%5csecret.txt', '/%00', '/%'],
])('AC-NFR-02: %s gives nothing', async (path) => {
  const base = await serve(application(build, await echo()));
  const { status, text } = await ask(base, path);
  expect([400, 404]).toContain(status);
  expect(text).toBe('');
});

test('AC-NFR-02: the API is asked with the address of this computer, not a claimed one', async () => {
  const base = await serve(application(build, await echo()));
  const { text } = await ask(base, '/api/v1/cities?x=%20', { 'x-forwarded-for': '9.9.9.9' });
  expect(JSON.parse(text)).toMatchObject({ url: '/api/v1/cities?x=%20', from: '127.0.0.1' });
});

test('AC-NFR-02: of the storage only the buckets are passed on, with the signed host', async () => {
  const base = await serve(storage(await echo(), ['media', 'tiles']));
  const { status, text } = await ask(base, '/media/1?X-Amz=1', { host: 'localhost:50004' });
  expect(status).toBe(200);
  expect(JSON.parse(text)).toMatchObject({ url: '/media/1?X-Amz=1', host: 'localhost:50004' });
  for (const path of [
    ...['/', '/minio/health/ready', '/minio/admin/v3/info', '/mediax/1', '/media/../minio/admin'],
    ...['/media/%2e%2e/minio/admin', '//minio/admin', '/%6dinio/admin'],
  ]) {
    expect({ path, ...(await ask(base, path)) }).toEqual({ path, status: 403, text: '' });
  }
});
