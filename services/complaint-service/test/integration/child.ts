import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import type { Settings } from '../../src/settings.ts';
import { Client } from './client.ts';

const toEnvironment = (settings: Settings) => ({
  COMPLAINT_SERVICE_PORT: String(settings.port),
  COMPLAINT_DATABASE_URL: settings.databaseUrl,
  RABBITMQ_URL: settings.rabbitUrl,
  GEO_SERVICE_URL: settings.geoUrl,
  GEO_COMPLAINT_TOKEN: settings.geoToken,
  CATALOG_SERVICE_URL: settings.catalogUrl,
  CATALOG_COMPLAINT_TOKEN: settings.catalogToken,
  MEDIA_SERVICE_URL: settings.mediaUrl,
  MEDIA_COMPLAINT_TOKEN: settings.mediaToken,
  IDENTITY_SERVICE_URL: settings.identityUrl,
  IDENTITY_COMPLAINT_TOKEN: settings.identityToken,
  COMPLAINT_GATEWAY_TOKEN: settings.gatewayToken,
  COMPLAINT_NOTIFICATION_TOKEN: settings.notificationToken,
  COMPLAINT_CATALOG_TOKEN: settings.categoryToken,
  COMPLAINT_ANALYTICS_TOKEN: settings.analyticsToken,
  COMPLAINT_GEO_TOKEN: settings.mapToken,
  ASSERTION_PUBLIC_KEY: settings.assertionPublicKey,
  COMPLAINT_RECOVERY_SECONDS: String(settings.recoverySeconds),
  COMPLAINT_RECOVERY_AFTER_SECONDS: String(settings.recoveryAfterSeconds),
  COMPLAINT_CITY_SYNC_SECONDS: String(settings.citySyncSeconds),
  COMPLAINT_OVERDUE_SECONDS: String(settings.overdueSeconds),
});

/** The real program in a process of its own, which a test can kill. */
export class ChildService extends Client {
  /** Everything it has written, over all its starts. */
  output = '';
  private process: ChildProcess | undefined;

  constructor(
    readonly settings: Settings,
    /** Settings as text, for what `Settings` cannot say: a missing or a wrong value. */
    private readonly over: Readonly<Record<string, string>> = {},
  ) {
    super(`http://127.0.0.1:${settings.port}`);
  }

  environment = () => ({ ...process.env, ...toEnvironment(this.settings), ...this.over });

  async start(): Promise<void> {
    // Without a wrapper around it, so that a signal reaches the service itself.
    this.process = spawn(process.execPath, ['--import', 'tsx', 'src/main.ts'], {
      cwd: fileURLToPath(new URL('../..', import.meta.url)),
      env: this.environment(),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const keep = (chunk: Buffer) => (this.output += chunk.toString());
    this.process.stdout?.on('data', keep);
    this.process.stderr?.on('data', keep);
    for (let round = 0; round < 100; round++) {
      const answer = await fetch(`${this.url}/health/ready`).catch(() => null);
      if (answer?.ok) return;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`The service did not start: ${this.output.slice(-500)}`);
  }

  async end(name: 'SIGKILL' | 'SIGTERM' = 'SIGKILL'): Promise<void> {
    const child = this.process;
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    const ended = once(child, 'exit');
    child.kill(name);
    await ended;
  }
}
