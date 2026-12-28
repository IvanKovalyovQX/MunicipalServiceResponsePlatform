import assert from 'node:assert/strict';
import { X509Certificate } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, test } from 'vitest';
import { AUTHORITY_PREFIX, makeCertificate } from './certificate.ts';

const folder = mkdtempSync(join(tmpdir(), 'msrp-human-spec-'));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

test('spec 4.5: one server certificate for this computer, for a week, and no key to sign more', () => {
  const made = makeCertificate(folder);
  assert.deepEqual(readdirSync(folder).sort(), ['server-key.pem', 'server.pem', 'trust-me.pem']);
  const authority = new X509Certificate(readFileSync(made.authority));
  const server = new X509Certificate(readFileSync(made.cert));
  assert.ok(authority.ca && !server.ca);
  assert.equal(authority.subject, `CN=${made.name}`);
  assert.ok(made.name.startsWith(AUTHORITY_PREFIX));
  assert.ok(server.verify(authority.publicKey));
  assert.match(server.subjectAltName ?? '', /^DNS:localhost, IP Address:127\.0\.0\.1, IP.*:1$/);
  assert.deepEqual(server.keyUsage, ['1.3.6.1.5.5.7.3.1']);
  const days = (Date.parse(server.validTo) - Date.parse(server.validFrom)) / 86_400_000;
  assert.equal(days, 7);
});

test('who trusts the authority reaches the server without a warning, everybody else does not', async () => {
  const { authority, cert, key } = makeCertificate(folder);
  const tls = { cert: readFileSync(cert), key: readFileSync(key) };
  const server = createServer(tls, (_, answer) => answer.end('ok'));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const ask = (ca?: Buffer) =>
    new Promise<string>((resolve) => {
      const options = { host: '127.0.0.1', port, servername: 'localhost', agent: false };
      request({ ...options, ...(ca && { ca }) }, (answer) => {
        answer.resume();
        resolve('trusted');
      })
        .on('error', (error: NodeJS.ErrnoException) => resolve(error.code ?? 'error'))
        .end();
    });
  assert.equal(await ask(readFileSync(authority)), 'trusted');
  assert.notEqual(await ask(), 'trusted');
  server.close();
});

test('without openssl it says so and leaves no key', () => {
  const empty = mkdtempSync(join(folder, 'empty-'));
  assert.throws(() => makeCertificate(empty, '/nonexistent/openssl'), /install OpenSSL/);
  assert.deepEqual(readdirSync(empty), []);
});
