/* The proxy with real sockets of this computer and a certificate made for the test. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import { request } from 'node:https';
import { connect, type AddressInfo, type Socket } from 'node:net';
import { networkInterfaces } from 'node:os';
import { dirname } from 'node:path';
import { after, before, test } from 'node:test';
import { makeCertificate, type Certificate } from './certificate.ts';
import { startProxy, type Proxy } from './proxy.ts';

let certificate: Certificate;
let inner: Server;
let target: string;
let proxy: Proxy;
let port: number;
let seen: IncomingHttpHeaders;

before(async () => {
  certificate = makeCertificate();
  inner = createServer((req, res) => {
    seen = req.headers;
    const [, from, to] = /bytes=(\d+)-(\d+)/.exec(req.headers.range ?? '') ?? [];
    if (from) {
      res.writeHead(206, { 'content-range': `bytes ${from}-${to}/10` });
      res.end('0123456789'.slice(Number(from), Number(to) + 1));
    } else {
      res.writeHead(200, { 'set-cookie': ['a=1; Secure', 'b=2; Secure'] });
      req.pipe(res);
    }
  });
  inner.on('upgrade', (_req, socket: Socket) => {
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\nupgrade: echo\r\nconnection: upgrade\r\n\r\n',
    );
    socket.pipe(socket);
  });
  await new Promise<void>((resolve) => inner.listen(0, '127.0.0.1', resolve));
  target = `http://127.0.0.1:${(inner.address() as AddressInfo).port}`;
  proxy = await startProxy([{ port: 0, target }], certificate);
  port = proxy.ports[0] ?? 0;
});
after(async () => {
  await proxy.close();
  inner.close();
  certificate.remove();
});

interface Options {
  readonly host?: string;
  readonly method?: string;
  readonly headers?: Record<string, string>;
  readonly body?: string;
}
/** The certificate is checked, as Node does it for the fixtures of the journeys. */
function ask({ host = '127.0.0.1', body, ...options }: Options = {}) {
  const ca = readFileSync(certificate.cert);
  return new Promise<{ status?: number; headers: IncomingHttpHeaders; text: string }>(
    (resolve, reject) => {
      const req = request(
        { host, port, ca, servername: 'localhost', agent: false, ...options },
        (res) => {
          let text = '';
          res.setEncoding('utf8').on('data', (part: string) => (text += part));
          res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text }));
        },
      );
      req.on('error', reject).end(body);
    },
  );
}

void test('stage1-browsers AC-02: a request passes with its host, body and cookies, and no added address', async () => {
  const headers = { host: 'localhost:5379' };
  const { status, headers: answer, text } = await ask({ method: 'POST', headers, body: 'photo' });
  assert.deepEqual([status, text], [200, 'photo']);
  assert.deepEqual(answer['set-cookie'], ['a=1; Secure', 'b=2; Secure']);
  assert.equal(seen.host, 'localhost:5379');
  assert.equal(seen['x-forwarded-for'], undefined);
});

void test('stage1-browsers AC-02: a part of a file is answered as a part', async () => {
  const { status, headers, text } = await ask({ headers: { range: 'bytes=2-4' } });
  assert.deepEqual([status, headers['content-range'], text], [206, 'bytes 2-4/10', '234']);
});

void test('stage1-browsers AC-02: a WebSocket connection passes both ways', async () => {
  const answer = await new Promise<string>((resolve, reject) => {
    const headers = { connection: 'Upgrade', upgrade: 'echo' };
    const ca = readFileSync(certificate.cert);
    const req = request({ host: '127.0.0.1', port, ca, headers, agent: false });
    req.on('upgrade', (_res, socket) => {
      socket.on('data', (data: Buffer) => {
        resolve(data.toString());
        socket.destroy();
      });
      socket.write('hello');
    });
    req.on('error', reject).end();
  });
  assert.equal(answer, 'hello');
});

void test('stage1-browsers AC-06: only this computer reaches it, over both of its own addresses', async () => {
  assert.equal((await ask()).status, 200);
  assert.equal((await ask({ host: '::1' })).status, 200);
  const outside = Object.values(networkInterfaces())
    .flatMap((it) => it ?? [])
    .filter(({ internal, family }) => !internal && family === 'IPv4');
  for (const { address } of outside) {
    const isOpen = await new Promise<boolean>((resolve) => {
      const socket = connect({ host: address, port });
      socket.on('connect', () => resolve(true)).on('error', () => resolve(false));
      socket.on('connect', () => socket.destroy());
    });
    assert.equal(isOpen, false, 'open to the network');
  }
});

void test('stage1-browsers AC-04: a port in use is named, and no other port stays open', async () => {
  const free = await startProxy([{ port: 0, target }], certificate);
  const [first = 0] = free.ports;
  await free.close();
  const both = [
    { port: first, target },
    { port, target },
  ];
  await assert.rejects(startProxy(both, certificate), new RegExp(`port ${port} is taken`));
  const again = await startProxy([{ port: first, target }], certificate);
  await again.close();
});

void test('stage1-browsers AC-06: without its certificate it does not start', async () => {
  await assert.rejects(startProxy([{ port: 0, target }], { cert: '/none', key: '/none' }));
});

void test('stage1-browsers AC-04 AC-06: a missing openssl is named, and a removed certificate is gone', () => {
  assert.throws(() => makeCertificate('/no/such/openssl'), /openssl was not found/);
  assert.throws(() => makeCertificate('false'), /openssl ended with 1/);
  const made = makeCertificate();
  assert.ok(existsSync(made.key) && !made.key.startsWith(process.cwd()));
  made.remove();
  assert.equal(existsSync(dirname(made.key)), false);
});
