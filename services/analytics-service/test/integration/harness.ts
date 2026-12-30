import { spawn, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { ANALYTICS_COMPLAINTS_QUEUE, EVENT_EXCHANGE } from '@msrp/contracts/events';
import { requireEnv } from '@msrp/service-kit';
import { declareQueues } from '@msrp/service-kit/events';
import { createVirtualHost, freePort, TcpProxy, type VirtualHost } from '@msrp/test-kit';
import { connect, type ChannelModel, type ConfirmChannel } from 'amqplib';
import pg from 'pg';
import { afterAll, afterEach, beforeAll, expect, vi } from 'vitest';
import type { ComplaintEvent } from '../../src/domain/complaint-facts.ts';
import { migrateAnalyticsDatabase } from '../../src/infrastructure/migrate.ts';
import { CLOSINGS, COMPLAINTS } from '../fixtures/reference-dataset.ts';
import { HistoryStandIn, readerSettings, TOKEN } from './history-stand-in.ts';

const folder = fileURLToPath(new URL('../..', import.meta.url));
const { name: QUEUE, deadLetterName: DEAD } = ANALYTICS_COMPLAINTS_QUEUE;
export const PATIENCE = { timeout: 30_000, interval: 50 };

type Row = Record<string, unknown>;
export interface Snapshot {
  readonly complaints: readonly Row[];
  readonly closings: readonly Row[];
}

/** The program itself in a process of its own, with everything that it writes. */
export class Program {
  output = '';
  private readonly process: ChildProcess;
  readonly exited: Promise<number | null>;

  constructor(command: string, args: readonly string[], environment: Record<string, string>) {
    this.process = spawn(command, args, {
      cwd: folder,
      env: { ...process.env, ...environment },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const keep = (chunk: Buffer) => (this.output += chunk.toString());
    this.process.stdout?.on('data', keep);
    this.process.stderr?.on('data', keep);
    this.exited = once(this.process, 'close').then(([code]) => code as number | null);
  }

  async end(signal: 'SIGKILL' | 'SIGTERM' = 'SIGTERM'): Promise<void> {
    this.process.kill(signal);
    await this.exited;
  }

  /** The error lines, as objects. */
  errors(): Record<string, unknown>[] {
    return this.output
      .split('\n')
      .filter((line) => line.startsWith('{"service"'))
      .map((line) => JSON.parse(line) as Record<string, unknown>)
      .filter(({ level }) => level === 'error');
  }
}

/** Own database and broker space for a spec file. Empty before each test that calls `reset`. */
export class Harness {
  readonly history = new HistoryStandIn();
  readonly programs = new Set<Program>();

  constructor(
    readonly pool: pg.Pool,
    readonly databaseUrl: string,
    private readonly vhost: VirtualHost,
    readonly channel: ConfirmChannel,
    readonly database: TcpProxy,
    readonly port: number,
  ) {}

  private environment(): Record<string, string> {
    const url = new URL(this.databaseUrl);
    url.host = `127.0.0.1:${this.database.port}`;
    return {
      ANALYTICS_DATABASE_URL: url.href,
      ANALYTICS_SERVICE_PORT: String(this.port),
      RABBITMQ_URL: this.vhost.url(),
      COMPLAINT_SERVICE_URL: this.history.url,
      COMPLAINT_ANALYTICS_TOKEN: TOKEN,
      // It knows no cities, and no test here reads the figures.
      ...readerSettings(this.history.url),
    };
  }

  /** Resolves when the program answers. */
  async start(over: Record<string, string> = {}): Promise<Program> {
    const environment = { ...this.environment(), ...over };
    const args = ['--import', 'tsx', 'src/main.ts'];
    const program = new Program(process.execPath, args, environment);
    this.programs.add(program);
    await vi.waitFor(async () => expect(await this.health('live')).toBe(200), PATIENCE);
    return program;
  }

  /** The command as a person runs it. */
  rebuild(): Program {
    const program = new Program('pnpm', ['run', 'facts:rebuild'], this.environment());
    this.programs.add(program);
    return program;
  }

  health = async (kind: 'live' | 'ready') =>
    (await fetch(`http://127.0.0.1:${this.port}/health/${kind}`).catch(() => null))?.status;

  /** The queue as the publisher declares it before analytics-service exists. */
  declareQueue = () => declareQueues(this.channel, [ANALYTICS_COMPLAINTS_QUEUE]);

  async publish(events: readonly ComplaintEvent[]): Promise<void> {
    for (const event of events) {
      const content = Buffer.from(JSON.stringify(event));
      this.channel.publish(EVENT_EXCHANGE, event.type, content, { persistent: true });
    }
    await this.channel.waitForConfirms();
  }

  async send(content: string): Promise<void> {
    this.channel.sendToQueue(QUEUE, Buffer.from(content), { persistent: true });
    await this.channel.waitForConfirms();
  }

  waiting = async () => (await this.channel.checkQueue(QUEUE)).messageCount;
  dead = async () => (await this.channel.checkQueue(DEAD)).messageCount;
  takeDead = () => this.channel.get(DEAD, { noAck: true });

  /** Until so many different events from the queue were applied. */
  untilProcessed = (count: number) =>
    vi.waitFor(async () => expect(await this.count('processed_event')).toBe(count), PATIENCE);
  untilComplete = () =>
    vi.waitFor(async () => expect((await this.state()).completed_at).not.toBeNull(), PATIENCE);

  async rows<T extends Row = Row>(text: string, values: readonly unknown[] = []): Promise<T[]> {
    return (await this.pool.query<T>(text, [...values])).rows;
  }
  async count(table: string): Promise<number> {
    const [row] = await this.rows<{ n: number }>(`SELECT count(*)::int AS n FROM ${table}`);
    return row?.n ?? 0;
  }
  async state() {
    const rows = await this.rows<{ completed_at: Date | null; last_read_at: Date | null }>(
      'SELECT * FROM history_state',
    );
    expect(rows).toHaveLength(1);
    return rows[0] as (typeof rows)[number];
  }

  /** The facts with the names and forms of the reference dataset. */
  async facts(): Promise<Snapshot> {
    const plain = (rows: Row[]) => JSON.parse(JSON.stringify(rows)) as Row[];
    const complaints = await this.rows(
      `SELECT complaint_id, city_id, submitted_at, first_unit_id, first_district_id, state, unit_id,
         district_id, state_version, is_overdue, rejected_at, rejected_unit_id, rejected_district_id
       FROM complaint_fact ORDER BY complaint_id`,
    );
    const closings = await this.rows(
      'SELECT * FROM complaint_closing ORDER BY complaint_id, resolution_no',
    );
    return { complaints: plain(complaints), closings: plain(closings) };
  }
  /** Every column, the versions too. */
  everything = async () => [
    await this.rows('SELECT * FROM complaint_fact ORDER BY complaint_id'),
    await this.rows('SELECT * FROM complaint_closing ORDER BY complaint_id, resolution_no'),
  ];

  async endPrograms(): Promise<void> {
    await Promise.all([...this.programs].map((program) => program.end('SIGKILL')));
    this.programs.clear();
  }

  /** As a new installation: no facts, no queue, no history. */
  async reset(): Promise<void> {
    await this.endPrograms();
    await this.rows('TRUNCATE complaint_closing, complaint_fact, processed_event');
    await this.rows('UPDATE history_state SET completed_at = NULL, last_read_at = NULL');
    await this.channel.deleteQueue(QUEUE);
    await this.channel.deleteQueue(DEAD);
    Object.assign(this.history, { events: [], pageSize: 500, requests: 0, mostAtOnce: 0 });
  }
}

export function expectDataset(facts: Snapshot): void {
  expect(facts.complaints).toEqual(COMPLAINTS);
  expect(facts.closings).toEqual(CLOSINGS);
}

/** Call once per file. Each test begins with nothing. */
export function useHarness(): { readonly h: Harness } {
  const holder = {} as { h: Harness };
  const cleanups: (() => Promise<unknown>)[] = [];
  beforeAll(async () => {
    const base = new URL(requireEnv('ANALYTICS_TEST_DATABASE_URL'));
    if (base.pathname !== '/analytics_test') throw new Error('Refusing to use this database');
    const name = `analytics_test_${randomBytes(6).toString('hex')}`;
    const administer = async (statement: string) => {
      const client = new pg.Client({ connectionString: base.href });
      await client.connect();
      await client.query(statement).finally(() => client.end());
    };
    await administer(`CREATE DATABASE ${name}`);
    cleanups.unshift(() => administer(`DROP DATABASE ${name} WITH (FORCE)`));
    const url = new URL(base);
    url.pathname = `/${name}`;
    await migrateAnalyticsDatabase(url.href);
    const pool = new pg.Pool({ connectionString: url.href, max: 2 });
    pool.on('error', () => undefined);
    cleanups.unshift(() => pool.end());
    const vhost = await createVirtualHost('analytics');
    cleanups.unshift(() => vhost.remove());
    const connection: ChannelModel = await connect(vhost.url());
    cleanups.unshift(() => connection.close());
    const channel = await connection.createConfirmChannel();
    const proxy = new TcpProxy({ host: base.hostname, port: Number(base.port || 5432) });
    await proxy.up();
    cleanups.unshift(() => proxy.down());
    const port = await freePort(30_000, 39_000);
    const h = new Harness(pool, url.href, vhost, channel, proxy, port);
    await h.history.up();
    cleanups.unshift(() => h.history.down());
    cleanups.unshift(() => h.endPrograms());
    holder.h = h;
  });
  afterEach(() => holder.h.reset());
  afterAll(async () => {
    for (const cleanup of cleanups) await cleanup();
  });
  return holder;
}
