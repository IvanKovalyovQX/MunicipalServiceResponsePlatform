import { once } from 'node:events';
import { createReadStream } from 'node:fs';
import { connect, type Socket } from 'node:net';
import { OutageError, type Scanner, type Verdict } from '../application/ports.ts';
import { readReply } from './clamd-reply.ts';

const CHUNK = 1024 * 1024;
const LONGEST_REPLY = 4_096;
/** Longer than `MaxScanTime` in infra/clamav/clamd.conf, so that its verdict arrives. */
export const VERDICT_MS = 150_000;

export interface ClamdOptions {
  readonly host: string;
  readonly port: number;
  /** Without any progress for this long while sending, the scanner counts as away. */
  readonly timeoutMs?: number;
  /** For the verdict on the whole file. */
  readonly verdictMs?: number;
  readonly pingMs?: number;
}

export class ClamdScanner implements Scanner {
  constructor(private readonly options: ClamdOptions) {}

  async scan(path: string, signal: AbortSignal): Promise<Verdict> {
    const { host, port, timeoutMs = 60_000, verdictMs = VERDICT_MS } = this.options;
    const socket = connect({ host, port });
    const stop = () => socket.destroy(new Error('Stopped'));
    signal.addEventListener('abort', stop, { once: true });
    let hasGivenUp = false;
    socket.setTimeout(timeoutMs, () => {
      hasGivenUp = true;
      socket.destroy(new Error('No progress'));
    });
    let reply = '';
    let failure: unknown;
    let isSent = false;
    socket.setEncoding('utf8');
    socket.on('data', (data: string) => {
      reply = (reply + data).slice(0, LONGEST_REPLY);
    });
    socket.on('error', (error) => {
      failure ??= error;
    });
    const closed = new Promise<void>((resolve) => socket.once('close', () => resolve()));
    await Promise.all([
      this.send(socket, path, closed).then(
        () => {
          isSent = true;
          socket.setTimeout(verdictMs);
        },
        (error: unknown) => {
          failure ??= error;
          socket.destroy();
        },
      ),
      closed,
    ]);
    signal.removeEventListener('abort', stop);
    signal.throwIfAborted();
    // The scanner answers early and hangs up when it has seen enough, which breaks the sending.
    const verdict = readReply(reply);
    if (verdict) return verdict;
    // It has the whole file and answers others, so the file may be the reason: an attempt counts.
    if (isSent && hasGivenUp && (await this.answers())) throw new Error('No verdict in time');
    throw new OutageError('scanner', failure);
  }

  private async answers(): Promise<boolean> {
    const { host, port, pingMs = 5_000 } = this.options;
    const socket = connect({ host, port }, () => socket.write('zPING\0'));
    const timer = setTimeout(() => socket.destroy(), pingMs);
    let reply = '';
    socket.setEncoding('utf8');
    socket.on('data', (data: string) => {
      reply = (reply + data).slice(0, LONGEST_REPLY);
    });
    socket.on('error', () => undefined);
    await new Promise<void>((resolve) => socket.once('close', () => resolve()));
    clearTimeout(timer);
    return reply === 'PONG\0';
  }

  /** The INSTREAM protocol: chunks with their length, then a chunk of length zero. */
  private async send(socket: Socket, path: string, closed: Promise<void>): Promise<void> {
    const write = async (data: Buffer | string) => {
      if (socket.destroyed) throw new Error('The scanner hung up');
      if (!socket.write(data)) await Promise.race([once(socket, 'drain'), closed]);
    };
    await write('zINSTREAM\0');
    for await (const chunk of createReadStream(path, { highWaterMark: CHUNK })) {
      const data = chunk as Buffer;
      const length = Buffer.alloc(4);
      length.writeUInt32BE(data.length);
      await write(length);
      await write(data);
    }
    await write(Buffer.alloc(4));
  }
}
