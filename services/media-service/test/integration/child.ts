import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Settings } from '../../src/settings.ts';
import { Client, type TestClock } from './client.ts';

const toEnvironment = (settings: Settings) => ({
  MEDIA_SERVICE_PORT: String(settings.port),
  MEDIA_DATABASE_URL: settings.databaseUrl,
  RABBITMQ_URL: settings.rabbitUrl,
  CATALOG_SERVICE_URL: settings.catalogUrl,
  CATALOG_MEDIA_TOKEN: settings.catalogToken,
  ASSERTION_PUBLIC_KEY: settings.assertionPublicKey,
  MEDIA_TOOLS_IMAGE: settings.toolsImage,
  CLAMAV_HOST: settings.scanner.host,
  CLAMAV_PORT: String(settings.scanner.port),
  S3_ENDPOINT: settings.storage.endpoint,
  S3_PUBLIC_ENDPOINT: settings.storage.publicEndpoint,
  S3_REGION: settings.storage.region,
  S3_ACCESS_KEY: settings.storage.accessKeyId,
  S3_SECRET_KEY: settings.storage.secretAccessKey,
  MEDIA_UPLOAD_BUCKET: settings.storage.uploadBucket,
  MEDIA_BUCKET: settings.storage.resultBucket,
  MEDIA_GATEWAY_TOKEN: settings.gatewayToken,
  MEDIA_COMPLAINT_TOKEN: settings.complaintToken,
  MEDIA_RETRY_SECONDS: String(settings.retrySeconds),
  MEDIA_LEASE_SECONDS: String(settings.leaseSeconds),
  MEDIA_SWEEP_SECONDS: String(settings.sweepSeconds),
  MEDIA_CLEANUP_SECONDS: String(settings.cleanupSeconds),
  MEDIA_PHOTO_TIMEOUT_SECONDS: String(settings.timeoutSeconds.PHOTO),
  MEDIA_VIDEO_TIMEOUT_SECONDS: String(settings.timeoutSeconds.VIDEO),
});

/** The real program in a process of its own, which a test can kill or suspend. */
export class ChildService extends Client {
  private process: ChildProcess | undefined;
  /** The end of what it has written, for the message when it does not start. */
  private output = '';

  constructor(
    readonly settings: Settings,
    clock: TestClock,
  ) {
    super(`http://127.0.0.1:${settings.port}`, clock);
  }

  async start(): Promise<void> {
    // Without a wrapper around it, so that a signal reaches the service itself.
    this.process = spawn(process.execPath, ['--import', 'tsx', 'src/main.ts'], {
      cwd: fileURLToPath(new URL('../..', import.meta.url)),
      env: { ...process.env, ...toEnvironment(this.settings) },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const keep = (chunk: Buffer) => (this.output = (this.output + chunk.toString()).slice(-1000));
    this.process.stdout?.on('data', keep);
    this.process.stderr?.on('data', keep);
    for (let round = 0; round < 100 && this.process.exitCode === null; round++) {
      // Whoever else listens on the port may never answer.
      const signal = AbortSignal.timeout(5000);
      const answer = await fetch(`${this.url}/health/ready`, { signal }).catch(() => null);
      if (answer?.ok) return;
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    throw new Error(`The service did not start (port ${this.settings.port}): ${this.output}`);
  }

  signal = (name: 'SIGSTOP' | 'SIGCONT') => this.process?.kill(name);

  /** The program keeps its work folder for its next start, which a test does not need. */
  async dispose(): Promise<void> {
    await this.end();
    await rm(join(tmpdir(), `msrp-media-${this.settings.port}`), { recursive: true, force: true });
  }

  async end(name: 'SIGKILL' | 'SIGTERM' = 'SIGKILL'): Promise<void> {
    const child = this.process;
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const ended = once(child, 'exit');
    child.kill('SIGCONT');
    child.kill(name);
    await ended;
  }
}
