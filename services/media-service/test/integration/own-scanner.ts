import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);
export const docker = async (...args: string[]) => (await run('docker', args)).stdout.trim();
/** The image of the development scanner, so nothing new is downloaded. */
const IMAGE = 'msrp-clamav';

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

/** A small scanner of one test file, which it may stop. It knows only the test signature. */
export class OwnScanner {
  private folder = '';
  port = 0;

  private constructor(private readonly name: string) {}

  /** With a name of the caller, others can remove it when this process is stopped. */
  static async start(
    settings: readonly string[] = [],
    name = `msrp-test-clamav-${randomBytes(6).toString('hex')}`,
  ): Promise<OwnScanner> {
    const scanner = new OwnScanner(name);
    scanner.folder = await mkdtemp(join(tmpdir(), 'msrp-clamav-'));
    scanner.port = await freePort();
    const lines = ['Foreground yes', 'LogTime yes', 'TCPSocket 3310', 'TCPAddr 0.0.0.0'];
    await writeFile(join(scanner.folder, 'clamd.conf'), [...lines, ...settings, ''].join('\n'));
    const signature = Buffer.from(['MSRP-TEST-', 'SIGNATURE-7f3a'].join('')).toString('hex');
    await writeFile(join(scanner.folder, 'test.ndb'), `Test.Own:0:*:${signature}\n`);
    try {
      await scanner.run();
    } catch (error) {
      await scanner.remove();
      throw error;
    }
    return scanner;
  }

  private async run(): Promise<void> {
    await docker(
      ...['run', '-d', '--name', this.name, '-p', `127.0.0.1:${this.port}:3310`],
      ...['-v', `${this.folder}:/own:ro`, '--entrypoint', 'sh', IMAGE],
      '-c',
      'mkdir -p /tmp/db && cp /own/test.ndb /tmp/db/ && ' +
        'cp /own/clamd.conf /tmp/clamd.conf && echo "DatabaseDirectory /tmp/db" >> /tmp/clamd.conf ' +
        '&& exec clamd --config-file=/tmp/clamd.conf',
    );
    await this.waitUntilReady();
  }

  stop = () => docker('stop', '-t', '1', this.name);
  suspend = () => docker('pause', this.name);
  resume = () => docker('unpause', this.name);
  async startAgain(): Promise<void> {
    await docker('start', this.name);
    await this.waitUntilReady();
  }
  async remove(): Promise<void> {
    await docker('rm', '-f', this.name);
    await rm(this.folder, { recursive: true, force: true });
  }

  private async waitUntilReady(): Promise<void> {
    const ask = "exec 3<>/dev/tcp/127.0.0.1/3310; printf 'zPING\\0' >&3; head -c 4 <&3";
    for (let round = 0; round < 60; round++) {
      const answer = await docker('exec', this.name, 'bash', '-c', ask).catch(() => '');
      if (answer === 'PONG') return;
      await pause(250);
    }
    throw new Error(`The scanner did not start: ${await docker('logs', this.name)}`);
  }
}
