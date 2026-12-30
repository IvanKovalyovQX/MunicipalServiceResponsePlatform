import { randomBytes } from 'node:crypto';
import { cp, mkdir, mkdtemp, realpath, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { OwnScanner } from 'media-service/test-scanner';
import { DATABASES } from '../../src/domain/databases.ts';
import {
  PREFIX,
  startBroker,
  startMail,
  startMinio,
  startPostgres,
  startRedis,
  type BrokerContainer,
  type MailContainer,
  type MinioContainer,
  type PostgresContainer,
  type RedisContainer,
} from './containers.ts';
import { withPool } from './data-d.ts';
import { DockerShim } from './docker-shim.ts';
import { hostOfDocker } from './run.ts';
import { freePort, portSetting, Processes, SERVICES } from './services.ts';
import { systemEnv } from './system-env.ts';
import type { Env } from './targets.ts';

interface Parts {
  readonly postgres: PostgresContainer;
  readonly minio: MinioContainer;
  readonly broker: BrokerContainer;
  readonly redis: RedisContainer;
  readonly mail: MailContainer;
  readonly scanner: OwnScanner;
}
export interface Side {
  readonly name: string;
  readonly env: Env;
  readonly processes: Processes;
}

interface Wish {
  /** Take the place of the settings that the tests use. */
  readonly settings?: Env;
  readonly publicHosts?: readonly string[];
  readonly title?: string;
  /** For a system that people use or that is measured. Backups do not know it yet. */
  readonly withAnalytics?: boolean;
}

/** Everything that the platform needs, made for one test file and removed after it. */
export class SystemWorld {
  readonly ports: Set<number>;
  private readonly sides: Side[] = [];

  private constructor(
    private readonly wish: Wish,
    readonly id: string,
    readonly folder: string,
    readonly parts: Parts,
  ) {
    const { postgres, minio, broker, redis, mail, scanner } = parts;
    this.ports = new Set([postgres.port, minio.port, broker.port, redis.port, scanner.port]);
    this.ports.add(mail.smtpPort).add(mail.httpPort);
  }

  /** A kept one is for people: `test:stack down` removes it. */
  static async create({
    id = randomBytes(4).toString('hex'),
    isKept = false,
    /** Settings of the database server, as after `postgres -c`. */
    database = [],
    /** A name by which `downSystem` finds the scanner too. */
    isScannerNamed = false,
    ...wish
  }: Wish & {
    id?: string;
    isKept?: boolean;
    database?: readonly string[];
    isScannerNamed?: boolean;
  } = {}) {
    const folder = await realpath(await mkdtemp(join(tmpdir(), 'bktest-')));
    const started = await Promise.allSettled([
      startPostgres(`${PREFIX}${id}-pg`, database, { isKept }),
      startMinio(`${PREFIX}${id}-s3`, { isKept }),
      startBroker(`${PREFIX}${id}-mq`),
      startRedis(`${PREFIX}${id}-redis`),
      startMail(`${PREFIX}${id}-mail`),
      OwnScanner.start([], ...(isScannerNamed ? [`${PREFIX}${id}-clamav`] : [])),
    ] as const);
    const failed = started.find((it) => it.status === 'rejected');
    if (failed) {
      for (const it of started) if (it.status === 'fulfilled') await it.value.remove();
      await rm(folder, { recursive: true, force: true });
      throw failed.reason;
    }
    const [postgres, minio, broker, redis, mail, scanner] = started.map(
      (it) => it.status === 'fulfilled' && it.value,
    ) as unknown as [
      PostgresContainer,
      MinioContainer,
      BrokerContainer,
      RedisContainer,
      MailContainer,
      OwnScanner,
    ];
    return new SystemWorld(wish, id, folder, { postgres, minio, broker, redis, mail, scanner });
  }

  administer = (statement: string) =>
    withPool(this.parts.postgres.url('postgres'), (pool) => pool.query(statement));

  /** Databases without tables, no buckets, an empty broker. `src` and `dst` never share anything. */
  async side(
    name: string,
    totp: { key: string; id: string },
    /** The other keys of the services, as an operator keeps them: `.env` is not in a backup. */
    like?: Side,
  ): Promise<Side> {
    const { postgres, minio, broker, redis, mail, scanner } = this.parts;
    for (const it of DATABASES) await this.administer(`CREATE DATABASE ${name}_${it}`);
    await broker.addVhost(name);
    const taken: number[] = [];
    for (let index = 0; index <= SERVICES.length; index++) taken.push(await freePort());
    for (const port of taken) this.ports.add(port);
    const service = Object.fromEntries(SERVICES.map((it, index) => [it, taken[index]])) as Record<
      (typeof SERVICES)[number],
      number
    >;
    const made = systemEnv({
      database: (it) => postgres.url(`${name}_${it}`),
      storage: minio,
      buckets: { media: `${name}-media`, uploads: `${name}-uploads`, tiles: `${name}-tiles` },
      broker: broker.url(name),
      redis: redis.url(this.sides.length),
      ...{ smtpPort: mail.smtpPort, scannerPort: scanner.port, service, totp },
      webPort: taken.at(-1) ?? 0,
    });
    const kept = Object.entries(like?.env ?? {}).filter(([key]) =>
      /_TOKEN$|^ASSERTION_|_HMAC_KEY$/.test(key),
    );
    const extra = this.wish.withAnalytics ? await this.analytics(name) : {};
    const env: Env = { ...made, ...extra, ...Object.fromEntries(kept), ...this.wish.settings };
    const folder = join(this.folder, name);
    await mkdir(folder);
    await Processes.prepare(folder);
    const shim = await DockerShim.create(join(folder, 'bin'));
    const { publicHosts, title } = this.wish;
    const dockerHost = await hostOfDocker();
    const around = { folder, shim, dockerHost, ports: this.ports, publicHosts, title };
    const side = { name, env, processes: new Processes(env, around) };
    this.sides.push(side);
    return side;
  }

  private async analytics(name: string): Promise<Env> {
    await this.administer(`CREATE DATABASE ${name}_analytics`);
    const port = await freePort();
    this.ports.add(port);
    const database = this.parts.postgres.url(`${name}_analytics`);
    return { ANALYTICS_DATABASE_URL: database, [portSetting('analytics')]: String(port) };
  }

  /** With `BKTEST_LOGS`, a CI run keeps what the services have written. All data is invented. */
  private async saveLogs(): Promise<void> {
    const to = process.env.BKTEST_LOGS;
    if (!to) return;
    const filter = async (path: string) =>
      (await stat(path)).isDirectory() || path.endsWith('.log');
    for (const { name } of this.sides) {
      await cp(join(this.folder, name), join(to, this.id, name), { recursive: true, filter });
    }
  }

  async close(): Promise<void> {
    for (const { processes } of this.sides) await processes.close();
    await this.saveLogs();
    await Promise.all(
      Object.values(this.parts).map((it: { remove(): Promise<void> }) => it.remove()),
    );
    for (const { processes } of this.sides) await processes.assertOwnConnections();
    await rm(this.folder, { recursive: true, force: true });
  }
}
