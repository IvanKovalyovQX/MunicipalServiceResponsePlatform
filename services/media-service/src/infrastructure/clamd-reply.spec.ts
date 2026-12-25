import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server, type Socket } from 'node:net';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, test } from 'vitest';
import { OutageError } from '../application/ports.ts';
import { ClamdScanner, VERDICT_MS } from './clamd-scanner.ts';

const CONTENT = Buffer.alloc(2_500_000, 7);
let folder: string;
let file: string;
let server: Server | undefined;
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'msrp-clamd-'));
  file = join(folder, 'file');
  writeFileSync(file, CONTENT);
});
afterAll(() => rmSync(folder, { recursive: true }));
afterEach(() => new Promise((resolve) => (server ? server.close(resolve) : resolve(null))));

/** A scanner that reads the whole stream and then does what the test says. */
async function scannerThat(
  answer: (socket: Socket, content: Buffer) => void,
  verdictMs = 2_000,
  pong = '',
) {
  server = createServer((socket) => {
    const parts: Buffer[] = [];
    let isAnswered = false;
    socket.on('error', () => undefined);
    socket.on('data', (part: Buffer) => {
      if (part.toString() === 'zPING\0') return void (pong && socket.end(pong));
      parts.push(part);
      if (isAnswered || !part.subarray(-4).equals(Buffer.alloc(4))) return;
      isAnswered = true;
      answer(socket, Buffer.concat(parts));
    });
  });
  await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return new ClamdScanner({ host: '127.0.0.1', port, verdictMs, pingMs: 200 });
}
const saying = (reply: string) => scannerThat((socket) => socket.end(reply));
const { signal } = new AbortController();

test('AC-31 DF-06: the whole file is sent, in chunks with their length', async () => {
  let received: Buffer = Buffer.alloc(0);
  const scanner = await scannerThat((socket, content) => {
    received = content;
    socket.end('stream: OK\0');
  });
  expect(await scanner.scan(file, signal)).toBe('CLEAN');
  expect(received.subarray(0, 10).toString()).toBe('zINSTREAM\0');
  const chunks: Buffer[] = [];
  for (let at = 10; ;) {
    const length = received.readUInt32BE(at);
    if (length === 0) break;
    chunks.push(received.subarray(at + 4, at + 4 + length));
    at += 4 + length;
  }
  expect(Buffer.concat(chunks).equals(CONTENT)).toBe(true);
});

describe('AC-33 DF-06: every answer of the scanner', () => {
  test.each([
    ['stream: OK\0', 'CLEAN'],
    ['stream: Some.Name FOUND\0', 'UNSAFE'],
    ['stream: OK FOUND\0', 'UNSAFE'],
    ['stream: Heuristics.Limits.Exceeded.MaxFileSize FOUND\0', 'LIMIT_EXCEEDED'],
    ['INSTREAM size limit exceeded. ERROR\0', 'LIMIT_EXCEEDED'],
  ])('%j means %s', async (reply, verdict) => {
    expect(await (await saying(reply)).scan(file, signal)).toBe(verdict);
  });

  test.each([
    '',
    'stream: OK',
    'stream: O',
    'OK\0',
    'stream: OK\0stream: Some.Name FOUND\0',
    'stream: Can not open file ERROR\0',
    'UNKNOWN COMMAND\0',
  ])('%j is no verdict, so the file waits', async (reply) => {
    await expect((await saying(reply)).scan(file, signal)).rejects.toBeInstanceOf(OutageError);
  });
});

test('AC-36: a broken, silent or missing scanner is an outage', async () => {
  const cut = await scannerThat((socket) => socket.destroy());
  await expect(cut.scan(file, signal)).rejects.toBeInstanceOf(OutageError);
  await new Promise((resolve) => server?.close(resolve));
  const silent = await scannerThat(() => undefined, 200);
  await expect(silent.scan(file, signal)).rejects.toBeInstanceOf(OutageError);
  const nobody = new ClamdScanner({ host: '127.0.0.1', port: 1 });
  await expect(nobody.scan(file, signal)).rejects.toBeInstanceOf(OutageError);
});

test('AC-31: a verdict that comes before the end of the file counts', async () => {
  server = createServer((socket) => {
    socket.on('error', () => undefined);
    socket.once('data', () => socket.end('INSTREAM size limit exceeded. ERROR\0'));
  });
  await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const scanner = new ClamdScanner({ host: '127.0.0.1', port, timeoutMs: 2_000 });
  expect(await scanner.scan(file, signal)).toBe('LIMIT_EXCEEDED');
});

test('AC-56: a stopped job does not wait for the scanner', async () => {
  const scanner = await scannerThat(() => undefined);
  const stopping = new AbortController();
  setTimeout(() => stopping.abort(new Error('removed')), 50);
  await expect(scanner.scan(file, stopping.signal)).rejects.toThrow('removed');
});

describe('AC-36 AC-40 DF-14: a file that the scanner does not finish', () => {
  test('is not an outage while the scanner answers others, so it uses attempts up', async () => {
    const busy = await scannerThat(() => undefined, 200, 'PONG\0');
    const error: unknown = await busy.scan(file, signal).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(OutageError);
  });

  test('gets the verdict of the scanner before the client gives up', () => {
    const config = readFileSync(
      new URL('../../../../infra/clamav/clamd.conf', import.meta.url),
      'utf8',
    );
    const longest = Number(/^MaxScanTime (\d+)$/m.exec(config)?.[1]);
    expect(longest).toBeGreaterThan(0);
    // The scanner looks at its clock only now and then.
    expect(VERDICT_MS).toBeGreaterThanOrEqual(longest + 30_000);
  });
});
